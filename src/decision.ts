/**
 * Agent decision engine for Long Tail Scout.
 *
 * The deterministic CoinGecko score (src/scoring.ts) says how interesting
 * a pool looks. This module decides what to *do* about it, weighing the
 * things a score cannot see:
 *   - mint safety from Solana RPC (live freeze/mint authority = rug risk)
 *   - execution reality from Jupiter (routable? price impact?)
 *   - trending overlap from CoinGecko (independent confirmation)
 *   - the wallet itself (a 0-SOL wallet can only watch; position size is
 *     capped by both wallet share and pool liquidity)
 *
 * Every decision carries its reasons and blockers in plain language, so a
 * human can audit or override it. Pure function, deterministic, and it
 * never builds or signs a transaction — maxPositionSol is a research
 * guardrail, not an order. Not financial advice.
 */

import type {
  AgentDecision,
  MintSafety,
  ScoredPool,
  SwapQuote,
} from "./types.js";

export interface DecisionInputs {
  scored: ScoredPool;
  safety: MintSafety | null;
  quote: SwapQuote | null;
  /** True when the mint also appears in CoinGecko trending_pools. */
  trending: boolean;
  /** Wallet SOL balance, when the wallet snapshot succeeded. */
  walletSol: number | null;
  /** SOL price USD (CoinGecko), for liquidity-based sizing. */
  solPriceUsd: number | null;
  /** SOL amount the Jupiter quote was priced at. */
  quoteSol: number;
}

const RANK = { AVOID: 0, RESEARCH: 1, WATCH: 2 } as const;
type Verdict = AgentDecision["verdict"];

function downgrade(v: Verdict): Verdict {
  return v === "WATCH" ? "RESEARCH" : "AVOID";
}

export function decide(input: DecisionInputs): AgentDecision {
  const { scored, safety, quote, trending, walletSol, solPriceUsd } = input;
  const p = scored.pool;
  let verdict: Verdict = scored.label;
  const reasons: string[] = [];
  const blockers: string[] = [];

  reasons.push(
    `CoinGecko score ${scored.score}/100 (momentum ${scored.parts.momentum}, ` +
      `volume ${scored.parts.volume}, liquidity ${scored.parts.liquidity}, ` +
      `buy pressure ${scored.parts.buyPressure}).`,
  );
  if (scored.buyShareH24 !== null) {
    reasons.push(
      `${(scored.buyShareH24 * 100).toFixed(0)}% of 24h transactions are buys ` +
        `(${p.buysH24 ?? 0} buys / ${p.sellsH24 ?? 0} sells).`,
    );
  }
  if (trending) {
    reasons.push("Also in CoinGecko trending pools — independent confirmation.");
  }

  // --- Mint safety gates (Solana RPC) ---
  if (safety) {
    if (safety.freezeAuthority) {
      verdict = "AVOID";
      blockers.push(
        "Freeze authority is live on-chain: holder accounts can be frozen. Hard avoid.",
      );
    } else if (safety.mintAuthority) {
      verdict = downgrade(verdict);
      blockers.push(
        "Mint authority is live on-chain: supply can be inflated. Verdict downgraded.",
      );
    } else if (safety.risk === "low") {
      reasons.push("Mint + freeze authority renounced on-chain.");
    }
    const dangerousExt = (safety.extensions ?? []).filter((e) =>
      ["transferFeeConfig", "transferHook", "permanentDelegate", "defaultAccountState"].includes(e),
    );
    if (dangerousExt.length > 0) {
      verdict = "AVOID";
      blockers.push(
        `Token-2022 extension(s) ${dangerousExt.join(", ")} can tax/block/seize transfers. Hard avoid.`,
      );
    }
    if (safety.risk === "unknown") {
      verdict = verdict === "WATCH" ? "RESEARCH" : verdict;
      blockers.push("Mint account unreadable on-chain — safety unverified.");
    }
  }

  // --- Execution reality (Jupiter quote) ---
  if (quote) {
    if (!quote.ok) {
      if (verdict === "WATCH") verdict = "RESEARCH";
      blockers.push("No Jupiter route yet — cannot actually be bought via Jupiter.");
    } else if (quote.priceImpactPct > 5) {
      verdict = "AVOID";
      blockers.push(
        `Jupiter price impact ${quote.priceImpactPct.toFixed(2)}% at ${input.quoteSol} SOL — exit would be brutal.`,
      );
    } else if (quote.priceImpactPct > 2) {
      verdict = downgrade(verdict);
      blockers.push(
        `Jupiter price impact ${quote.priceImpactPct.toFixed(2)}% at ${input.quoteSol} SOL — size down or skip.`,
      );
    } else {
      reasons.push(
        `Jupiter routes it with ${quote.priceImpactPct.toFixed(4)}% price impact at ${input.quoteSol} SOL.`,
      );
    }
  }

  // --- Liquidity floor ---
  if (p.reserveUsd < 2000 && verdict === "WATCH") {
    verdict = "RESEARCH";
    blockers.push("Reserve under $2,000 — too thin for a WATCH verdict.");
  }

  // --- Position guardrail: min(wallet share, liquidity share) ---
  let maxPositionSol = 0;
  if (verdict !== "AVOID") {
    const byWallet = walletSol !== null ? walletSol * 0.02 : 0;
    const byLiquidity =
      solPriceUsd && solPriceUsd > 0 ? (p.reserveUsd * 0.005) / solPriceUsd : 0;
    maxPositionSol = Math.round(Math.min(byWallet, byLiquidity) * 10000) / 10000;
    if (walletSol !== null && walletSol <= 0) {
      reasons.push("Wallet holds 0 SOL — watch only, no position possible.");
    } else if (maxPositionSol > 0) {
      reasons.push(
        `Guardrail: max ${maxPositionSol} SOL (2% of wallet, 0.5% of pool reserve — whichever is smaller).`,
      );
    }
  }

  const confidence: AgentDecision["confidence"] =
    blockers.length === 0 && safety?.risk === "low" && quote?.ok
      ? "high"
      : blockers.length >= 2 || safety?.risk === "unknown"
        ? "low"
        : "medium";

  const nextCheck =
    verdict === "WATCH"
      ? "Re-run in 1h: verdict holds only if buy pressure stays >55% and reserve does not drop >30%."
      : verdict === "RESEARCH"
        ? "Re-run in 1h: upgrade needs rising h1 volume share plus a Jupiter route with <2% impact."
        : "Skip. Reconsider only if authorities are renounced and liquidity deepens above $10k.";

  return {
    mint: p.baseMint,
    symbol: p.baseSymbol,
    score: scored.score,
    verdict,
    confidence,
    reasons,
    blockers,
    maxPositionSol,
    nextCheck,
  };
}

export { RANK };
