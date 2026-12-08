/**
 * Deterministic scoring for Long Tail Scout (v2).
 *
 * Pure functions: the same pool data always produces the same score.
 * No randomness, no wall-clock input (pool age is computed from the
 * `createdAt` the API reported, against the run's own fetch time — the
 * score is reproducible from the saved snapshot.json).
 *
 * Every component is driven by CoinGecko Onchain data, including the
 * fields v1 discarded: buy/sell split, per-window volume (h1/h6/h24)
 * and per-window price change (m5/h1/h6/h24).
 *
 * Composite score 0–100:
 *   momentum     0–26  multi-window: 24h move, confirmed (or contradicted)
 *                       by the 1h move; parabolic spikes are capped
 *   volume       0–22  log-scale 24h volume + acceleration bonus when the
 *                       last hour carries an outsized share of the day
 *   liquidity    0–22  log-scale USD reserve
 *   activity     0–10  24h transaction count
 *   buyPressure  0–12  buys as a share of 24h transactions (sample-gated)
 *   freshness    0–8   how recently the pool was created
 *   penalties    0–-25 thin liquidity, sharp dump, unverified metadata,
 *                       sell-dominated flow
 *
 * Labels: WATCH >= 70, RESEARCH 45–69, AVOID < 45. The label is only an
 * input to the agent decision (src/decision.ts), which can downgrade it
 * for mint-safety or execution reasons. Research signal, not advice.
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

  // --- momentum (0–26): 24h move, scaled, capped when parabolic ---
  const chg = pool.changeH24Pct;
  let momentum: number;
  if (chg >= 300) {
    momentum = 20;
    flags.push("Parabolic +300% in 24h — spike risk, momentum capped");
  } else if (chg >= 100) {
    momentum = 18 + Math.min(5, (chg - 100) / 200);
  } else if (chg >= 20) {
    momentum = 12 + ((chg - 20) / 80) * 6;
  } else if (chg >= 0) {
    momentum = 6 + (chg / 20) * 6;
  } else if (chg >= -20) {
    momentum = 4 + ((chg + 20) / 20) * 2;
  } else if (chg >= -50) {
    momentum = 2;
  } else {
    momentum = 0;
    flags.push(`Sharp dump ${chg.toFixed(1)}% in 24h`);
    penalties += 10;
  }
  // Multi-window confirmation: a 24h rise still rising in the last hour is
  // a live trend; a 24h rise already reversing in the last hour is fading.
  if (chg > 0 && pool.changeH1Pct > 2) {
    momentum += Math.min(3, pool.changeH1Pct / 10);
  } else if (chg > 20 && pool.changeH1Pct < -10) {
    momentum -= 3;
    flags.push(
      `Fading: +${chg.toFixed(0)}% in 24h but ${pool.changeH1Pct.toFixed(1)}% in the last hour`,
    );
  }
  if ((pool.changeM5Pct ?? 0) > 25) {
    flags.push(`Overheated: +${(pool.changeM5Pct ?? 0).toFixed(0)}% in 5 minutes`);
  }
  momentum = round1(clamp(momentum, 0, 26));

  // --- volume (0–22): level + acceleration ---
  let volume = logScale(pool.volumeH24Usd) * 18;
  const h1Share =
    pool.volumeH24Usd > 0 && pool.volumeH1Usd !== undefined
      ? pool.volumeH1Usd / pool.volumeH24Usd
      : null;
  if (h1Share !== null && pool.volumeH24Usd >= 500) {
    // A flat day would put ~4.2% of volume in the last hour. Well above
    // that means interest is accelerating right now, not yesterday.
    if (h1Share >= 0.25) volume += 4;
    else if (h1Share >= 0.12) volume += 2.5;
    else if (h1Share >= 0.06) volume += 1;
    if (h1Share >= 0.12) {
      flags.push(
        `Volume accelerating: ${(h1Share * 100).toFixed(0)}% of 24h volume in the last hour`,
      );
    }
  }
  volume = round1(clamp(volume, 0, 22));
  if (pool.volumeH24Usd < 100) flags.push("Very low 24h volume (< $100)");

  // --- liquidity (0–22) ---
  const liquidity = round1(logScale(pool.reserveUsd) * 22);
  if (pool.reserveUsd < 500) {
    flags.push("Very thin liquidity (reserve < $500) — high slippage risk");
    penalties += 10;
  } else if (pool.reserveUsd < 2000) {
    flags.push("Thin liquidity (reserve < $2,000)");
    penalties += 5;
  }

  // --- activity (0–10) ---
  const activity = round1(clamp(pool.txnsH24 / 200, 0, 1) * 10);

  // --- buy pressure (0–12): who is showing up, buyers or sellers? ---
  const buys = pool.buysH24 ?? 0;
  const sells = pool.sellsH24 ?? 0;
  const buyShareH24 = buys + sells > 0 ? buys / (buys + sells) : null;
  let buyPressure = 6; // neutral when CoinGecko reports no split (old snapshots)
  if (buyShareH24 !== null && buys + sells >= 20) {
    // 50% buys -> 6, 75% -> 12, 25% -> 0.
    buyPressure = round1(clamp((buyShareH24 - 0.25) * 24, 0, 12));
    if (buyShareH24 >= 0.65) {
      flags.push(`Buy pressure: ${(buyShareH24 * 100).toFixed(0)}% of 24h txns are buys`);
    } else if (buyShareH24 <= 0.35) {
      flags.push(
        `Sell-dominated: only ${(buyShareH24 * 100).toFixed(0)}% of 24h txns are buys`,
      );
      penalties += 5;
    }
  } else if (buyShareH24 !== null) {
    buyPressure = round1(clamp((buyShareH24 - 0.25) * 24, 0, 12) / 2 + 3);
  }

  // --- freshness (0–8): newer pools score higher ---
  const createdMs = Date.parse(pool.createdAt);
  const ageHours = Number.isFinite(createdMs) ? (nowMs - createdMs) / 3_600_000 : 24;
  const freshness = ageHours <= 1 ? 8 : ageHours <= 6 ? 6 : ageHours <= 24 ? 4 : 1;

  // --- metadata quality ---
  if (!pool.baseSymbol || pool.baseSymbol === "?" || pool.baseSymbol === "[invalid]") {
    flags.push("Unverified token metadata (symbol missing/invalid)");
    penalties += 5;
  }
  if (pool.fdvUsd === null) flags.push("FDV not reported by CoinGecko yet");

  const raw =
    momentum + volume + liquidity + activity + buyPressure + freshness - penalties;
  const score = round1(clamp(raw, 0, 100));

  const label: ScoredPool["label"] =
    score >= 70 ? "WATCH" : score >= 45 ? "RESEARCH" : "AVOID";

  const action =
    label === "WATCH"
      ? "Pantau ketat — cek keputusan agen + kuote swap Jupiter di bawah, lalu putuskan sendiri."
      : label === "RESEARCH"
        ? "Riset lebih lanjut — tunggu konfirmasi volume sebelum bertindak."
        : "Hindari untuk sekarang — sinyal terlalu lemah atau berisiko.";

  return {
    pool,
    score,
    label,
    flags,
    action,
    buyShareH24,
    parts: {
      momentum,
      volume,
      liquidity,
      activity,
      buyPressure,
      freshness,
      penalties,
    },
  };
}

/**
 * Rank pools by score (desc), ties broken by 24h volume (desc), then
 * collapse duplicate pools of the same mint (a token often launches on
 * several DEXes at once; the watchlist should show the token once, via
 * its strongest pool). Deterministic.
 */
export function rankPools(
  pools: PoolCandidate[],
  nowMs: number,
): { ranked: ScoredPool[]; duplicatesRemoved: number } {
  const scored = pools
    .map((p) => scorePool(p, nowMs))
    .sort((a, b) => b.score - a.score || b.pool.volumeH24Usd - a.pool.volumeH24Usd);
  const seenMints = new Set<string>();
  const ranked: ScoredPool[] = [];
  let duplicatesRemoved = 0;
  for (const s of scored) {
    if (s.pool.baseMint && seenMints.has(s.pool.baseMint)) {
      duplicatesRemoved++;
      continue;
    }
    if (s.pool.baseMint) seenMints.add(s.pool.baseMint);
    ranked.push(s);
  }
  return { ranked, duplicatesRemoved };
}
