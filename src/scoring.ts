/**
 * Deterministic scoring for Long Tail Scout.
 *
 * Pure functions: the same pool data always produces the same score.
 * No randomness, no wall-clock input (pool age is computed from the
 * `createdAt` the API reported, against the run's own fetch time — the
 * score is reproducible from the saved snapshot.json).
 *
 * Composite score 0–100:
 *   momentum   0–30  (24h price change; parabolic spikes are capped)
 *   volume     0–25  (log scale of 24h volume in USD)
 *   liquidity  0–25  (log scale of the USD reserve)
 *   activity   0–10  (24h transaction count)
 *   freshness  0–10  (how recently the pool was created)
 *   penalties  0–-25 (thin liquidity, sharp dump, unverified metadata)
 *
 * Labels: WATCH >= 70, RESEARCH 45–69, AVOID < 45.
 * This is a research signal, not financial advice.
 */

import type { PoolCandidate, ScoredPool } from "./types.js";

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/** log10 scale of a dollar amount, normalised to 0..1 between $10 and $1M. */
function logScale(usd: number): number {
  if (usd <= 0) return 0;
  return clamp((Math.log10(usd) - 1) / 5, 0, 1);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function scorePool(pool: PoolCandidate, nowMs: number): ScoredPool {
  const flags: string[] = [];
  let penalties = 0;

  // --- momentum (0–30): reward healthy rises, cap parabolic spikes ---
  const chg = pool.changeH24Pct;
  let momentum: number;
  if (chg >= 300) {
    momentum = 24;
    flags.push("Parabolic +300% in 24h — spike risk, momentum capped");
  } else if (chg >= 100) {
    momentum = 22 + Math.min(6, (chg - 100) / 200);
  } else if (chg >= 20) {
    momentum = 15 + ((chg - 20) / 80) * 7;
  } else if (chg >= 0) {
    momentum = 8 + (chg / 20) * 7;
  } else if (chg >= -20) {
    momentum = 5 + ((chg + 20) / 20) * 3;
  } else if (chg >= -50) {
    momentum = 2;
  } else {
    momentum = 0;
    flags.push(`Sharp dump ${chg.toFixed(1)}% in 24h`);
    penalties += 10;
  }

  // --- volume (0–25) ---
  const volume = round1(logScale(pool.volumeH24Usd) * 25);
  if (pool.volumeH24Usd < 100) flags.push("Very low 24h volume (< $100)");

  // --- liquidity (0–25) ---
  const liquidity = round1(logScale(pool.reserveUsd) * 25);
  if (pool.reserveUsd < 500) {
    flags.push("Very thin liquidity (reserve < $500) — high slippage risk");
    penalties += 10;
  } else if (pool.reserveUsd < 2000) {
    flags.push("Thin liquidity (reserve < $2,000)");
    penalties += 5;
  }

  // --- activity (0–10) ---
  const activity = round1(clamp(pool.txnsH24 / 200, 0, 1) * 10);

  // --- freshness (0–10): newer pools score higher ---
  const createdMs = Date.parse(pool.createdAt);
  const ageHours = Number.isFinite(createdMs) ? (nowMs - createdMs) / 3_600_000 : 24;
  const freshness = ageHours <= 1 ? 10 : ageHours <= 6 ? 8 : ageHours <= 24 ? 5 : 2;

  // --- metadata quality ---
  if (!pool.baseSymbol || pool.baseSymbol === "?" || pool.baseSymbol === "[invalid]") {
    flags.push("Unverified token metadata (symbol missing/invalid)");
    penalties += 5;
  }
  if (pool.fdvUsd === null) flags.push("FDV not reported by CoinGecko yet");

  const raw =
    momentum + volume + liquidity + activity + freshness - penalties;
  const score = round1(clamp(raw, 0, 100));

  const label: ScoredPool["label"] =
    score >= 70 ? "WATCH" : score >= 45 ? "RESEARCH" : "AVOID";

  const action =
    label === "WATCH"
      ? "Pantau ketat — cek kuote swap Jupiter di bawah, lalu putuskan sendiri."
      : label === "RESEARCH"
        ? "Riset lebih lanjut — tunggu konfirmasi volume sebelum bertindak."
        : "Hindari untuk sekarang — sinyal terlalu lemah atau berisiko.";

  return {
    pool,
    score,
    label,
    flags,
    action,
    parts: {
      momentum: round1(momentum),
      volume,
      liquidity,
      activity,
      freshness,
      penalties,
    },
  };
}

/** Rank pools by score (desc), ties broken by 24h volume (desc). Deterministic. */
export function rankPools(pools: PoolCandidate[], nowMs: number): ScoredPool[] {
  return pools
    .map((p) => scorePool(p, nowMs))
    .sort((a, b) => b.score - a.score || b.pool.volumeH24Usd - a.pool.volumeH24Usd);
}
