/**
 * Determinism tests for the scoring function.
 *
 * Run: npm test
 * The scoring is pure: same pool -> same score, every time. These tests
 * pin the exact scores of fixed fixtures so a regression is caught.
 */
import { scorePool, rankPools } from "../src/scoring.js";
import type { PoolCandidate } from "../src/types.js";

function pool(over: Partial<PoolCandidate>): PoolCandidate {
  return {
    poolAddress: "test",
    name: "TEST / SOL",
    baseMint: "TestMint111111111111111111111111111111111",
    baseSymbol: "TEST",
    baseName: "Test Token",
    quoteSymbol: "SOL",
    priceUsd: 0.001,
    fdvUsd: 100000,
    volumeH24Usd: 10000,
    changeH24Pct: 50,
    changeH1Pct: 5,
    reserveUsd: 10000,
    txnsH24: 200,
    createdAt: new Date(Date.now() - 30 * 60_000).toISOString(),
    dex: null,
    ...over,
  };
}

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`FAIL: ${msg}`);
  console.log(`ok: ${msg}`);
}

const now = Date.now();

// 1. Determinism: same input -> same score.
const a = scorePool(pool({}), now);
const b = scorePool(pool({}), now);
assert(a.score === b.score, `deterministic score (${a.score} === ${b.score})`);

// 2. Exact score of the baseline fixture (hand-computed):
//    momentum: chg +50 -> 15 + (30/80)*7 = 17.6
//    volume: log10(10000)=4 -> (4-1)/5=0.6 * 25 = 15
//    liquidity: log10(10000)=4 -> 0.6 * 25 = 15
//    activity: 200/200 = 1 -> 10
//    freshness: 30m old -> 10
//    penalties: 0
//    total = 17.6 + 15 + 15 + 10 + 10 = 67.6
assert(a.score === 67.6, `baseline fixture scores 67.6 (got ${a.score})`);
assert(a.label === "RESEARCH", `baseline label is RESEARCH (got ${a.label})`);

// 3. Ordering: strong pool beats weak pool.
const strong = scorePool(pool({}), now);
const weak = scorePool(
  pool({ volumeH24Usd: 10, reserveUsd: 100, changeH24Pct: -80, txnsH24: 2 }),
  now,
);
assert(strong.score > weak.score, `strong (${strong.score}) > weak (${weak.score})`);
assert(weak.label === "AVOID", `weak pool is AVOID (got ${weak.label})`);
assert(weak.flags.some((f) => f.includes("Sharp dump")), "weak pool flagged sharp dump");
assert(weak.flags.some((f) => f.includes("thin liquidity")), "weak pool flagged thin liquidity");

// 4. Parabolic spike is capped and flagged.
const spike = scorePool(pool({ changeH24Pct: 900 }), now);
assert(spike.parts.momentum === 24, `parabolic momentum capped at 24 (got ${spike.parts.momentum})`);
assert(spike.flags.some((f) => f.includes("Parabolic")), "spike flagged parabolic");

// 5. Invalid metadata is penalised.
const invalid = scorePool(pool({ baseSymbol: "[invalid]" }), now);
assert(invalid.parts.penalties >= 5, "invalid symbol penalised");

// 6. Ranking is deterministic and sorted.
const ranked = rankPools(
  [pool({ baseSymbol: "LOW", volumeH24Usd: 10 }), pool({ baseSymbol: "HIGH" }), pool({ baseSymbol: "MID", volumeH24Usd: 5000 })],
  now,
);
assert(
  ranked[0].score >= ranked[1].score && ranked[1].score >= ranked[2].score,
  "ranked list is sorted by score desc",
);

console.log("All scoring tests passed.");
