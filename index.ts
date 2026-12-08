/**
 * Long Tail Scout — entrypoint.
 *
 * Pipeline (all data live, nothing mocked):
 *   1. CoinGecko Onchain API  -> newest Solana pools (long-tail universe)
 *                                + trending pools when a Demo key is set
 *   2. Deterministic scoring   -> ranked watchlist (src/scoring.ts),
 *                                duplicate mints collapsed
 *   3. CoinGecko simple/price -> SOL market context
 *   4. Solana RPC (read-only) -> wallet snapshot + mint-safety checks
 *                                (mint/freeze authority, Token-2022)
 *   5. Jupiter Swap API        -> read-only swap quotes for the top 3
 *   6. Decision engine         -> verdict per token with reasons,
 *                                blockers and a position guardrail
 *                                (src/decision.ts)
 *   7. Report                  -> Markdown to stdout + output/report.md,
 *                                 output/report.json, output/snapshot.json
 *
 * Reproduce a past run without the network (byte-identical scores —
 * the snapshot carries its own fetch time):
 *   npm start -- --from-snapshot output/snapshot.json
 *
 * Data: CoinGecko API. This is research, not financial advice.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { loadConfig } from "./src/config.js";
import { CoinGeckoClient } from "./src/coingecko.js";
import { rankPools } from "./src/scoring.js";
import { getMintSafety, getWalletSnapshot } from "./src/solana.js";
import { getSwapQuote } from "./src/jupiter.js";
import { decide } from "./src/decision.js";
import { buildJson, buildMarkdown, summaryLine } from "./src/report.js";
import type {
  AgentDecision,
  MintSafety,
  PoolCandidate,
  ScoutReport,
  SwapQuote,
} from "./src/types.js";

// Piping stdout into `head` should not crash the run after the report
// has already been written to disk.
process.stdout.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code !== "EPIPE") throw err;
});

const HELP = `Long Tail Scout — Solana long-tail research agent.

Usage:
  npm install && npm start [-- --from-snapshot <path>]

Options:
  --from-snapshot <path>  Re-render a report from a saved snapshot.json
                          (no network calls; deterministic output).
  --help, -h              Show this help.

Environment (see .env.example):
  COINGECKO_API_KEY   Optional free Demo key. Without it the scout uses
                      only the keyless CoinGecko endpoints. With it, the
                      report also cross-checks trending pools.
  SOLANA_RPC_URL      Public Solana RPC (default: mainnet-beta).
  WALLET_ADDRESS      Public wallet inspected read-only.
  SCOUT_POOL_PAGES    Pages of new pools to scan (default 2).
  SCOUT_TOP_N         Watchlist size (default 10).
  SCOUT_QUOTE_SOL     SOL for Jupiter quotes (default 0.1).

Data: CoinGecko API — https://www.coingecko.com/en/api
`;

interface Snapshot {
  generatedAtUtc?: string;
  pools: PoolCandidate[];
  sol: ScoutReport["sol"];
  wallet: ScoutReport["wallet"];
  keyMode: ScoutReport["keyMode"];
  quotes: Record<string, SwapQuote>;
  safety?: Record<string, MintSafety>;
  trendingMints?: string[];
}

function buildDecisions(
  report: Omit<ScoutReport, "decisions">,
  quoteSol: number,
): Record<string, AgentDecision> {
  const trending = new Set(report.trendingMints);
  const decisions: Record<string, AgentDecision> = {};
  for (const scored of report.ranked) {
    decisions[scored.pool.baseMint] = decide({
      scored,
      safety: report.safety[scored.pool.baseMint] ?? null,
      quote: report.quotes[scored.pool.baseMint] ?? null,
      trending: trending.has(scored.pool.baseMint),
      walletSol: report.wallet?.solBalance ?? null,
      solPriceUsd: report.sol?.priceUsd ?? null,
      quoteSol,
    });
  }
  return decisions;
}

async function main(): Promise<void> {
  const config = loadConfig(process.argv.slice(2));
  if (config.help) {
    console.log(HELP);
    return;
  }

  let report: ScoutReport;

  if (config.fromSnapshot) {
    // --- Deterministic re-render from a saved snapshot (no network) ---
    const raw = JSON.parse(fs.readFileSync(config.fromSnapshot, "utf8")) as Snapshot;
    // Use the snapshot's own fetch time so freshness (and therefore every
    // score) reproduces exactly; old snapshots without one fall back to now.
    const generatedAtUtc = raw.generatedAtUtc ?? new Date().toISOString();
    const fetchMs = Date.parse(generatedAtUtc);
    const { ranked, duplicatesRemoved } = rankPools(
      raw.pools,
      Number.isFinite(fetchMs) ? fetchMs : Date.now(),
    );
    const base: Omit<ScoutReport, "decisions"> = {
      generatedAtUtc,
      dataSources: ["snapshot file (CoinGecko API data captured earlier)"],
      sol: raw.sol,
      wallet: raw.wallet,
      poolsScanned: raw.pools.length,
      duplicatesRemoved,
      keyMode: raw.keyMode,
      ranked: ranked.slice(0, config.topN),
      quotes: raw.quotes,
      safety: raw.safety ?? {},
      trendingMints: raw.trendingMints ?? [],
    };
    report = { ...base, decisions: buildDecisions(base, config.quoteSol) };
  } else {
    // --- Live run ---
    const nowMs = Date.now();
    const generatedAtUtc = new Date(nowMs).toISOString();
    const cg = new CoinGeckoClient(config.coingeckoBase, config.coingeckoApiKey);
    const pools = await cg.getNewPools(config.poolPages);
    const sol = await cg.getSolPrice().catch(() => null);

    // Trending cross-check (demo-key mode only; null in no-key mode).
    const trendingPools = await cg.getTrendingPools().catch(() => null);
    const trendingMints = (trendingPools ?? []).map((p) => p.baseMint);

    const wallet = await getWalletSnapshot(
      config.solanaRpcUrl,
      config.walletAddress,
      sol?.priceUsd ?? null,
    ).catch((err: unknown) => {
      console.error(`warning: wallet snapshot failed: ${err instanceof Error ? err.message : err}`);
      return null;
    });

    const { ranked: allRanked, duplicatesRemoved } = rankPools(pools, nowMs);
    const ranked = allRanked.slice(0, config.topN);

    // On-chain mint safety for every ranked token (one batched RPC call).
    const safety = await getMintSafety(
      config.solanaRpcUrl,
      ranked.map((r) => r.pool.baseMint),
    ).catch((err: unknown) => {
      console.error(`warning: mint safety failed: ${err instanceof Error ? err.message : err}`);
      return {} as Record<string, MintSafety>;
    });

    // Read-only Jupiter quotes for the top 3 (sequential: polite + deterministic order).
    const quotes: Record<string, SwapQuote> = {};
    for (const r of ranked.slice(0, 3)) {
      const lamports = Math.round(config.quoteSol * 1_000_000_000);
      quotes[r.pool.baseMint] = await getSwapQuote(r.pool.baseMint, lamports);
      await new Promise((resolve) => setTimeout(resolve, 400));
    }

    const base: Omit<ScoutReport, "decisions"> = {
      generatedAtUtc,
      dataSources: [
        "CoinGecko API — onchain new_pools (Solana)",
        ...(trendingPools ? ["CoinGecko API — onchain trending_pools (Solana)"] : []),
        "CoinGecko API — simple/price (SOL)",
        "Solana JSON-RPC — getBalance, getTokenAccountsByOwner, getSlot, getMultipleAccounts (mint safety)",
        "Jupiter Swap API — v1 quote (read-only)",
      ],
      sol,
      wallet,
      poolsScanned: pools.length,
      duplicatesRemoved,
      keyMode: cg.keyMode,
      ranked,
      quotes,
      safety,
      trendingMints,
    };
    report = { ...base, decisions: buildDecisions(base, config.quoteSol) };

    // Save the raw snapshot so this exact run can be reproduced offline.
    fs.mkdirSync(config.outDir, { recursive: true });
    const snapshot: Snapshot = {
      generatedAtUtc,
      pools,
      sol,
      wallet,
      keyMode: cg.keyMode,
      quotes,
      safety,
      trendingMints,
    };
    fs.writeFileSync(
      path.join(config.outDir, "snapshot.json"),
      JSON.stringify(snapshot, null, 2),
    );
  }

  const markdown = buildMarkdown(report);
  console.log(markdown);
  console.log(`\n${summaryLine(report.ranked)}`);

  fs.mkdirSync(config.outDir, { recursive: true });
  fs.writeFileSync(path.join(config.outDir, "report.md"), markdown + "\n");
  fs.writeFileSync(path.join(config.outDir, "report.json"), buildJson(report));
  console.error(`\nSaved: ${config.outDir}/report.md, ${config.outDir}/report.json` +
    (config.fromSnapshot ? "" : `, ${config.outDir}/snapshot.json`));
}

main().catch((err: unknown) => {
  console.error(`long-tail-scout failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
