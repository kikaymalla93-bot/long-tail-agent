/**
 * Report builders for Long Tail Scout.
 *
 * Two outputs from the same data: a Markdown report (printed to stdout and
 * saved to output/report.md) and a structured JSON report (output/report.json).
 * Every number carries its source, and every data section ends with a
 * CoinGecko attribution line.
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

export function buildMarkdown(report: ScoutReport): string {
  const nowMs = Date.parse(report.generatedAtUtc);
  const lines: string[] = [];
  const wib = new Date(nowMs + 7 * 3_600_000).toISOString().replace("T", " ").slice(0, 19);

  lines.push(`# Long Tail Scout — Solana Long-Tail Research Report`);
  lines.push(``);
  lines.push(`Generated: ${report.generatedAtUtc} (UTC) / ${wib} (WIB)`);
  lines.push(`Mode: CoinGecko ${report.keyMode === "demo-key" ? "Demo API key" : "no-key (public endpoints only)"}`);
  lines.push(`Sources: ${report.dataSources.join(" · ")}`);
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
    lines.push(`- SPL token accounts: ${w.tokenAccounts.length === 0 ? "none" : ""}`);
    for (const t of w.tokenAccounts) {
      lines.push(`  - \`${t.mint}\`: ${t.uiAmount} (decimals ${t.decimals})`);
    }
    lines.push(`- Slot: ${fmtNum(w.slot)}`);
  } else {
    lines.push(`- Wallet snapshot unavailable in this run.`);
  }
  lines.push(`- _Data: Solana JSON-RPC (getBalance, getTokenAccountsByOwner, getSlot). Read-only; no private key is used._`);
  lines.push(``);

  // --- Watchlist ---
  lines.push(`## Watchlist — top ${report.ranked.length} newly launched Solana tokens`);
  lines.push(``);
  lines.push(`Ranked by the deterministic Long Tail score (momentum + volume + liquidity + activity + freshness, minus risk penalties). Data: CoinGecko Onchain API (new pools).`);
  lines.push(``);
  lines.push(`| # | Token | Price | 24h | Vol 24h | Reserve | Score | Verdict |`);
  lines.push(`|---|-------|-------|-----|---------|---------|-------|---------|`);
  report.ranked.forEach((r, i) => {
    const p = r.pool;
    lines.push(
      `| ${i + 1} | **${p.baseSymbol}** (${p.baseName.slice(0, 24)}) | ${fmtUsd(p.priceUsd)} | ${fmtPct(p.changeH24Pct)} | ${fmtUsd(p.volumeH24Usd)} | ${fmtUsd(p.reserveUsd)} | **${r.score}** | ${r.label} |`,
    );
  });
  lines.push(``);
  lines.push(`- _${ATTRIBUTION} (onchain new_pools endpoint)._`);
  lines.push(``);

  // --- Deep dive top 3 ---
  lines.push(`## Deep dive — top 3`);
  lines.push(``);
  for (const r of report.ranked.slice(0, 3)) {
    const p = r.pool;
    const q = report.quotes[p.baseMint];
    lines.push(`### ${r.label === "WATCH" ? "⭐" : ""} ${p.baseSymbol} — ${p.baseName}`);
    lines.push(``);
    lines.push(`- Pool: \`${p.poolAddress}\` (${ageText(p.createdAt, nowMs)})`);
    lines.push(`- Price: ${fmtUsd(p.priceUsd)} · 24h ${fmtPct(p.changeH24Pct)} · 1h ${fmtPct(p.changeH1Pct)}`);
    lines.push(`- Volume 24h: ${fmtUsd(p.volumeH24Usd)} · ${fmtNum(p.txnsH24)} txns · Reserve: ${fmtUsd(p.reserveUsd)}`);
    lines.push(`- FDV: ${p.fdvUsd === null ? "not reported yet" : fmtUsd(p.fdvUsd)}`);
    lines.push(`- Score: **${r.score}/100** (momentum ${r.parts.momentum} · volume ${r.parts.volume} · liquidity ${r.parts.liquidity} · activity ${r.parts.activity} · freshness ${r.parts.freshness} · penalties ${r.parts.penalties > 0 ? `-${r.parts.penalties}` : "0"})`);
    for (const f of r.flags) lines.push(`- ⚠️ ${f}`);
    lines.push(`- Suggested action: ${r.action}`);
    if (q) {
      if (q.ok) {
        // outAmount is in the token's raw units (decimals vary per token),
        // so it is shown raw rather than guessed into whole tokens.
        lines.push(
          `- Jupiter quote (read-only): ${q.inLamports / 1_000_000_000} SOL → ${fmtNum(Number(q.outAmount))} ${p.baseSymbol} (raw units), price impact ${q.priceImpactPct.toFixed(4)}%, ${q.routeSteps} route step(s).`,
        );
      } else {
        lines.push(`- Jupiter quote: unavailable — ${q.error ?? "no route"}.`);
      }
    }
    lines.push(`- _${ATTRIBUTION}; quote: Jupiter Swap API (api.jup.ag). Read-only quote, no transaction._`);
    lines.push(``);
  }

  lines.push(`## Methodology`);
  lines.push(``);
  lines.push(`1. Fetch the newest Solana pools from CoinGecko Onchain API (new_pools).`);
  lines.push(`2. Score each pool 0–100 with a pure, deterministic function (see src/scoring.ts).`);
  lines.push(`3. Rank, then enrich the top 3 with a read-only Jupiter swap quote.`);
  lines.push(`4. Read the configured wallet (SOL + SPL accounts) via public Solana RPC.`);
  lines.push(`5. Save the raw API snapshot to output/snapshot.json so any report can be reproduced with \`npm start -- --from-snapshot output/snapshot.json\`.`);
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
