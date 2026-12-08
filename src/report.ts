/**
 * Report builders for Long Tail Scout.
 *
 * Two outputs from the same data: a Markdown report (printed to stdout and
 * saved to output/report.md) and a structured JSON report (output/report.json).
 * Every number carries its source, and every data section ends with a
 * CoinGecko attribution line. The agent-decision section spells out why
 * each top token got its verdict, so a human can audit or override it.
 */

import type { ScoutReport, ScoredPool } from "./types.js";

const ATTRIBUTION = "Data: CoinGecko API — https://www.coingecko.com/en/api";

function fmtUsd(n: number): string {
  if (n === 0) return "$0";
  if (Math.abs(n) < 0.01) {
    // Tiny long-tail prices: show full decimals instead of scientific notation.
    const s = n.toFixed(12).replace(/0+$/, "").replace(/\.$/, "");
    return `$${s || "0"}`;
  }
  if (Math.abs(n) < 1) return `$${n.toFixed(4)}`;
  return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

function fmtNum(n: number): string {
  return n.toLocaleString("en-US");
}

function fmtPct(n: number): string {
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;
}

function ageText(iso: string, nowMs: number): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "unknown age";
  const mins = Math.max(0, Math.round((nowMs - ms) / 60_000));
  if (mins < 60) return `${mins}m old`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return `${hours}h ${mins % 60}m old`;
  return `${Math.floor(hours / 24)}d old`;
}

/** Whole-token amount from raw units, using on-chain decimals when known. */
function fmtQuoteOut(outAmount: string, decimals: number | null, symbol: string): string {
  const raw = Number(outAmount);
  if (decimals === null || !Number.isFinite(raw)) {
    return `${fmtNum(raw)} ${symbol} (raw units)`;
  }
  const whole = raw / 10 ** decimals;
  const shown =
    whole >= 1000
      ? whole.toLocaleString("en-US", { maximumFractionDigits: 0 })
      : whole.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return `${shown} ${symbol}`;
}

export function buildMarkdown(report: ScoutReport): string {
  const nowMs = Date.parse(report.generatedAtUtc);
  const lines: string[] = [];
  const wib = new Date(nowMs + 7 * 3_600_000).toISOString().replace("T", " ").slice(0, 19);
  const trending = new Set(report.trendingMints);

  lines.push(`# Long Tail Scout — Solana Long-Tail Research Report`);
  lines.push(``);
  lines.push(`Generated: ${report.generatedAtUtc} (UTC) / ${wib} (WIB)`);
  lines.push(`Mode: CoinGecko ${report.keyMode === "demo-key" ? "Demo API key" : "no-key (public endpoints only)"}`);
  lines.push(`Sources: ${report.dataSources.join(" · ")}`);
  lines.push(
    `Scanned ${report.poolsScanned} newest pools` +
      (report.duplicatesRemoved > 0
        ? ` (${report.duplicatesRemoved} duplicate-mint pools collapsed)`
        : "") +
      `.`,
  );
  lines.push(``);
  lines.push(`> This report is research, not financial advice. New Solana tokens are`);
  lines.push(`> extremely volatile and many go to zero. Always verify before acting.`);
  lines.push(``);

  // --- SOL context ---
  lines.push(`## SOL market context`);
  lines.push(``);
  if (report.sol) {
    lines.push(`- SOL price: **${fmtUsd(report.sol.priceUsd)}** (${fmtPct(report.sol.change24hPct)} in 24h)`);
  } else {
    lines.push(`- SOL price: unavailable in this run.`);
  }
  lines.push(`- _${ATTRIBUTION} (simple/price endpoint)._`);
  lines.push(``);

  // --- Wallet ---
  lines.push(`## Wallet snapshot (read-only)`);
  lines.push(``);
  if (report.wallet) {
    const w = report.wallet;
    lines.push(`- Address: \`${w.address}\``);
    lines.push(`- SOL balance: **${w.solBalance} SOL**${w.solValueUsd !== null ? ` (≈ ${fmtUsd(w.solValueUsd)})` : ""}`);
    lines.push(`- SPL + Token-2022 accounts: ${w.tokenAccounts.length === 0 ? "none" : ""}`);
    for (const t of w.tokenAccounts) {
      lines.push(`  - \`${t.mint}\`: ${t.uiAmount} (decimals ${t.decimals})`);
    }
    const held = report.ranked.filter((r) =>
      w.tokenAccounts.some((t) => t.mint === r.pool.baseMint),
    );
    lines.push(
      held.length > 0
        ? `- Already holds ${held.length} watchlist token(s): ${held.map((r) => r.pool.baseSymbol).join(", ")}`
        : `- Holds none of the current watchlist tokens.`,
    );
    lines.push(`- Slot: ${fmtNum(w.slot)}`);
  } else {
    lines.push(`- Wallet snapshot unavailable in this run.`);
  }
  lines.push(`- _Data: Solana JSON-RPC (getBalance, getTokenAccountsByOwner, getSlot). Read-only; no private key is used._`);
  lines.push(``);

  // --- Watchlist ---
  lines.push(`## Watchlist — top ${report.ranked.length} newly launched Solana tokens`);
  lines.push(``);
  lines.push(`Ranked by the deterministic Long Tail score v2 (multi-window momentum + volume level/acceleration + liquidity + activity + buy pressure + freshness, minus risk penalties). Verdict is the agent decision after mint-safety and execution checks. Data: CoinGecko Onchain API (new pools) + Solana RPC (mint safety).`);
  lines.push(``);
  lines.push(`| # | Token | DEX | Price | 24h | Buy% | Vol 24h | Reserve | Score | Safety | Verdict |`);
  lines.push(`|---|-------|-----|-------|-----|------|---------|---------|-------|--------|---------|`);
  report.ranked.forEach((r, i) => {
    const p = r.pool;
    const d = report.decisions[p.baseMint];
    const s = report.safety[p.baseMint];
    const buyPct = r.buyShareH24 !== null ? `${(r.buyShareH24 * 100).toFixed(0)}%` : "—";
    const safetyCell = s ? s.risk : "—";
    const trendMark = trending.has(p.baseMint) ? " 🔥" : "";
    lines.push(
      `| ${i + 1} | **${p.baseSymbol}**${trendMark} (${p.baseName.slice(0, 24)}) | ${p.dex ?? "—"} | ${fmtUsd(p.priceUsd)} | ${fmtPct(p.changeH24Pct)} | ${buyPct} | ${fmtUsd(p.volumeH24Usd)} | ${fmtUsd(p.reserveUsd)} | **${r.score}** | ${safetyCell} | ${d?.verdict ?? r.label} |`,
    );
  });
  lines.push(``);
  lines.push(`- _${ATTRIBUTION} (onchain new_pools endpoint); safety: Solana RPC getMultipleAccounts._`);
  lines.push(``);

  // --- Deep dive + agent decision, top 3 ---
  lines.push(`## Deep dive + agent decision — top 3`);
  lines.push(``);
  for (const r of report.ranked.slice(0, 3)) {
    const p = r.pool;
    const q = report.quotes[p.baseMint];
    const s = report.safety[p.baseMint];
    const d = report.decisions[p.baseMint];
    lines.push(`### ${d?.verdict === "WATCH" ? "⭐" : ""} ${p.baseSymbol} — ${p.baseName}`);
    lines.push(``);
    lines.push(
      `- Pool: \`${p.poolAddress}\` (${ageText(p.createdAt, nowMs)}${p.dex ? `, ${p.dex}` : ""}) · [Solscan pool](https://solscan.io/account/${p.poolAddress}) · [Solscan mint](https://solscan.io/token/${p.baseMint})`,
    );
    lines.push(
      `- Price: ${fmtUsd(p.priceUsd)} · 5m ${fmtPct(p.changeM5Pct ?? 0)} · 1h ${fmtPct(p.changeH1Pct)} · 6h ${fmtPct(p.changeH6Pct ?? 0)} · 24h ${fmtPct(p.changeH24Pct)}`,
    );
    lines.push(
      `- Volume: 1h ${fmtUsd(p.volumeH1Usd ?? 0)} · 6h ${fmtUsd(p.volumeH6Usd ?? 0)} · 24h ${fmtUsd(p.volumeH24Usd)} · ${fmtNum(p.txnsH24)} txns (${p.buysH24 ?? 0} buys / ${p.sellsH24 ?? 0} sells) · Reserve: ${fmtUsd(p.reserveUsd)}`,
    );
    lines.push(`- FDV: ${p.fdvUsd === null ? "not reported yet" : fmtUsd(p.fdvUsd)}`);
    lines.push(
      `- Score: **${r.score}/100** (momentum ${r.parts.momentum} · volume ${r.parts.volume} · liquidity ${r.parts.liquidity} · activity ${r.parts.activity} · buy pressure ${r.parts.buyPressure} · freshness ${r.parts.freshness} · penalties ${r.parts.penalties > 0 ? `-${r.parts.penalties}` : "0"})`,
    );
    for (const f of r.flags) lines.push(`- ⚠️ ${f}`);
    if (s) {
      lines.push(
        `- Mint safety (Solana RPC): risk **${s.risk}**, program ${s.program}, decimals ${s.decimals ?? "?"}, mint authority ${s.mintAuthority ?? "renounced"}, freeze authority ${s.freezeAuthority ?? "renounced"}.`,
      );
    }
    if (q) {
      if (q.ok) {
        lines.push(
          `- Jupiter quote (read-only): ${q.inLamports / 1_000_000_000} SOL → ${fmtQuoteOut(q.outAmount, s?.decimals ?? null, p.baseSymbol)}, price impact ${q.priceImpactPct.toFixed(4)}%, ${q.routeSteps} route step(s).`,
        );
      } else {
        lines.push(`- Jupiter quote: unavailable — ${q.error ?? "no route"}.`);
      }
    }
    if (d) {
      lines.push(
        `- **Agent decision: ${d.verdict}** (confidence ${d.confidence}, max position guardrail ${d.maxPositionSol} SOL)`,
      );
      for (const reason of d.reasons) lines.push(`  - ✓ ${reason}`);
      for (const blocker of d.blockers) lines.push(`  - ⛔ ${blocker}`);
      lines.push(`  - Next check: ${d.nextCheck}`);
    }
    lines.push(`- Suggested action: ${r.action}`);
    lines.push(`- _${ATTRIBUTION}; safety: Solana RPC; quote: Jupiter Swap API (api.jup.ag). Read-only, no transaction._`);
    lines.push(``);
  }

  lines.push(`## Methodology`);
  lines.push(``);
  lines.push(`1. Fetch the newest Solana pools from CoinGecko Onchain API (new_pools); in demo-key mode also cross-check trending_pools.`);
  lines.push(`2. Score each pool 0–100 with a pure, deterministic function (multi-window momentum, volume acceleration, buy pressure — see src/scoring.ts); collapse duplicate mints.`);
  lines.push(`3. Read every ranked mint account on-chain (Solana RPC getMultipleAccounts): mint/freeze authority, supply, decimals, Token-2022.`);
  lines.push(`4. Enrich the top 3 with a read-only Jupiter swap quote; read the configured wallet (SOL + SPL + Token-2022) via public Solana RPC.`);
  lines.push(`5. Decision engine (src/decision.ts) combines score + safety + price impact + wallet into a verdict with reasons, blockers and a position guardrail.`);
  lines.push(`6. Save the raw snapshot to output/snapshot.json so any report can be reproduced byte-identically with \`npm start -- --from-snapshot output/snapshot.json\`.`);
  lines.push(``);
  lines.push(`---`);
  lines.push(`_${ATTRIBUTION}. This tool is not affiliated with CoinGecko, Solana, or Jupiter._`);

  return lines.join("\n");
}

export function buildJson(report: ScoutReport): string {
  return JSON.stringify(report, null, 2);
}

/** Short one-line summary of a ranked list, for the console footer. */
export function summaryLine(ranked: ScoredPool[]): string {
  const watch = ranked.filter((r) => r.label === "WATCH").length;
  const research = ranked.filter((r) => r.label === "RESEARCH").length;
  const avoid = ranked.filter((r) => r.label === "AVOID").length;
  return `Scored ${ranked.length} pools: ${watch} WATCH · ${research} RESEARCH · ${avoid} AVOID.`;
}
