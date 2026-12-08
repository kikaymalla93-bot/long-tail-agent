/**
 * Determinism tests for the scoring function.
 *
 * Run: npm test
 * The scoring is pure: same pool -> same score, every time. These tests
 * pin the exact scores of fixed fixtures so a regression is caught.
 */
import { scorePool, rankPools } from "../src/scoring.js";
import { decide } from "../src/decision.js";
import type { MintSafety } from "../src/types.js";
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

// 2. Exact score of the baseline fixture, scoring v2 (hand-computed):
//    momentum: chg +50 -> 12 + (30/80)*6 = 14.25, +0.5 h1 confirmation = 14.8
//    volume: log10(10000)=4 -> (4-1)/5=0.6 * 18 = 10.8 (no h1 volume data)
//    liquidity: 0.6 * 22 = 13.2
//    activity: 200/200 = 1 -> 10
//    buy pressure: no buy/sell split in fixture -> neutral 6
//    freshness: 30m old -> 8
//    penalties: 0
//    total = 14.8 + 10.8 + 13.2 + 10 + 6 + 8 = 62.8
assert(a.score === 62.8, `baseline fixture scores 62.8 (got ${a.score})`);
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
assert(spike.parts.momentum === 20.5, `parabolic momentum capped (got ${spike.parts.momentum})`);
assert(spike.flags.some((f) => f.includes("Parabolic")), "spike flagged parabolic");

// 5. Invalid metadata is penalised.
const invalid = scorePool(pool({ baseSymbol: "[invalid]" }), now);
assert(invalid.parts.penalties >= 5, "invalid symbol penalised");

// 6. Ranking is deterministic and sorted.
const { ranked } = rankPools(
  [
    pool({ baseSymbol: "LOW", baseMint: "MintLow1111111111111111111111111111111111", volumeH24Usd: 10 }),
    pool({ baseSymbol: "HIGH", baseMint: "MintHigh111111111111111111111111111111111" }),
    pool({ baseSymbol: "MID", baseMint: "MintMid1111111111111111111111111111111111", volumeH24Usd: 5000 }),
  ],
  now,
);
assert(
  ranked[0].score >= ranked[1].score && ranked[1].score >= ranked[2].score,
  "ranked list is sorted by score desc",
);

// 7. Buy pressure: buy-dominated flow beats sell-dominated flow.
const buyHeavy = scorePool(pool({ buysH24: 180, sellsH24: 20 }), now);
const sellHeavy = scorePool(pool({ buysH24: 20, sellsH24: 180 }), now);
assert(buyHeavy.score > sellHeavy.score, "buy pressure lifts score");
assert(sellHeavy.flags.some((f) => f.includes("Sell-dominated")), "sell-dominated flagged");

// 8. Volume acceleration: same 24h volume, more of it in the last hour wins.
const accelerating = scorePool(pool({ volumeH1Usd: 4000 }), now);
const flat = scorePool(pool({ volumeH1Usd: 100 }), now);
assert(accelerating.score > flat.score, "volume acceleration lifts score");

// 9. Duplicate mints collapse to the strongest pool.
const dup = rankPools(
  [pool({ baseSymbol: "DUP" }), pool({ baseSymbol: "DUP", volumeH24Usd: 10 })],
  now,
);
assert(dup.ranked.length === 1 && dup.duplicatesRemoved === 1, "duplicate mint collapsed");

// 10. Decision engine: live freeze authority is a hard AVOID blocker.
const safetyBase: MintSafety = {
  mint: "TestMint111111111111111111111111111111111",
  program: "spl-token",
  decimals: 6,
  supply: "1000000000000",
  mintAuthority: null,
  freezeAuthority: null,
  isInitialized: true,
  extensions: [],
  risk: "low",
  notes: [],
};
const frozen = decide({
  scored: scorePool(pool({}), now),
  safety: { ...safetyBase, freezeAuthority: "SomeAuthority111111111111111111111111111", risk: "high" },
  quote: null,
  trending: false,
  walletSol: 10,
  solPriceUsd: 100,
  quoteSol: 0.1,
});
assert(frozen.verdict === "AVOID" && frozen.blockers.length > 0, "freeze authority blocks");

// 11. Decision engine: clean safety + cheap Jupiter route keeps verdict,
//     and the position guardrail respects wallet + liquidity caps.
const clean = decide({
  scored: scorePool(pool({ buysH24: 180, sellsH24: 20, volumeH1Usd: 4000 }), now),
  safety: safetyBase,
  quote: {
    mint: "TestMint111111111111111111111111111111111",
    inLamports: 100_000_000,
    outAmount: "1000000",
    priceImpactPct: 0.1,
    routeSteps: 1,
    ok: true,
  },
  trending: true,
  walletSol: 10,
  solPriceUsd: 100,
  quoteSol: 0.1,
});
assert(clean.verdict !== "AVOID", "clean token not avoided");
assert(clean.maxPositionSol <= 0.2, `guardrail caps at 2% of wallet (got ${clean.maxPositionSol})`);

console.log("All scoring + decision tests passed.");
