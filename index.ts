/**
 * Long Tail Scout — entrypoint.
 *
 * Pipeline (all data live, nothing mocked):
 *   1. CoinGecko Onchain API  -> newest Solana pools (long-tail universe)
 *   2. Deterministic scoring   -> ranked watchlist (src/scoring.ts)
 *   3. CoinGecko simple/price -> SOL market context
 *   4. Solana RPC (read-only) -> wallet SOL + SPL token snapshot
 *   5. Jupiter Swap API        -> read-only swap quotes for the top 3
 *   6. Report                  -> Markdown to stdout + output/report.md,
 *                                 output/report.json, output/snapshot.json
 *
 * Reproduce a past run without the network:
 *   npm start -- --from-snapshot output/snapshot.json
 *
 * Data: CoinGecko API. This is research, not financial advice.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { loadConfig } from "./src/config.js";
import { CoinGeckoClient } from "./src/coingecko.js";
import { rankPools } from "./src/scoring.js";
import { getWalletSnapshot } from "./src/solana.js";
import { getSwapQuote } from "./src/jupiter.js";
import { buildJson, buildMarkdown, summaryLine } from "./src/report.js";
import type { ScoutReport, SwapQuote } from "./src/types.js";

const HELP = `Long Tail Scout — Solana long-tail research agent.

Usage:
  npm install && npm start [-- --from-snapshot <path>]

Options:
  --from-snapshot <path>  Re-render a report from a saved snapshot.json
                          (no network calls; deterministic output).
  --help, -h              Show this help.

Environment (see .env.example):
  COINGECKO_API_KEY   Optional free Demo key. Without it the scout uses
                      only the keyless CoinGecko endpoints.
  SOLANA_RPC_URL      Public Solana RPC (default: mainnet-beta).
  WALLET_ADDRESS      Public wallet inspected read-only.
  SCOUT_POOL_PAGES    Pages of new pools to scan (default 2).
  SCOUT_TOP_N         Watchlist size (default 10).
  SCOUT_QUOTE_SOL     SOL for Jupiter quotes (default 0.1).

Data: CoinGecko API — https://www.coingecko.com/en/api
`;

async function main(): Promise<void> {
  const config = loadConfig(process.argv.slice(2));
  if (config.help) {
    console.log(HELP);
    return;
  }

  const nowMs = Date.now();
  const generatedAtUtc = new Date(nowMs).toISOString();
  let report: ScoutReport;

  if (config.fromSnapshot) {
    // --- Deterministic re-render from a saved snapshot (no network) ---
    const raw = JSON.parse(fs.readFileSync(config.fromSnapshot, "utf8")) as {
      pools: import("./src/types.js").PoolCandidate[];
      sol: ScoutReport["sol"];
      wallet: ScoutReport["wallet"];
      keyMode: ScoutReport["keyMode"];
      quotes: Record<string, SwapQuote>;
    };
    const ranked = rankPools(raw.pools, nowMs);
    report = {
      generatedAtUtc,
      dataSources: ["snapshot file (CoinGecko API data captured earlier)"],
      sol: raw.sol,
      wallet: raw.wallet,
      poolsScanned: raw.pools.length,
      keyMode: raw.keyMode,
      ranked: ranked.slice(0, config.topN),
      quotes: raw.quotes,
    };
  } else {
    // --- Live run ---
    const cg = new CoinGeckoClient(config.coingeckoBase, config.coingeckoApiKey);
    const pools = await cg.getNewPools(config.poolPages);
    const sol = await cg.getSolPrice().catch(() => null);
    const wallet = await getWalletSnapshot(
      config.solanaRpcUrl,
      config.walletAddress,
      sol?.priceUsd ?? null,
    ).catch((err: unknown) => {
      console.error(`warning: wallet snapshot failed: ${err instanceof Error ? err.message : err}`);
      return null;
    });

    const ranked = rankPools(pools, nowMs).slice(0, config.topN);

    // Read-only Jupiter quotes for the top 3 (sequential: polite + deterministic order).
    const quotes: Record<string, SwapQuote> = {};
    for (const r of ranked.slice(0, 3)) {
      const lamports = Math.round(config.quoteSol * 1_000_000_000);
      quotes[r.pool.baseMint] = await getSwapQuote(r.pool.baseMint, lamports);
      await new Promise((resolve) => setTimeout(resolve, 400));
    }

    report = {
      generatedAtUtc,
      dataSources: [
        "CoinGecko API — onchain new_pools (Solana)",
        "CoinGecko API — simple/price (SOL)",
        "Solana JSON-RPC — getBalance, getTokenAccountsByOwner, getSlot",
        "Jupiter Swap API — v1 quote (read-only)",
      ],
      sol,
      wallet,
      poolsScanned: pools.length,
      keyMode: cg.keyMode,
      ranked,
      quotes,
    };

    // Save the raw snapshot so this exact run can be reproduced offline.
    fs.mkdirSync(config.outDir, { recursive: true });
    fs.writeFileSync(
      path.join(config.outDir, "snapshot.json"),
      JSON.stringify(
        { pools, sol, wallet, keyMode: cg.keyMode, quotes },
        null,
        2,
      ),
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
