/**
 * Shared types for Long Tail Scout.
 *
 * Every number in a report traces back to a live API response:
 * CoinGecko (pools, prices), Solana RPC (wallet), Jupiter (quotes).
 * Nothing is mocked and nothing is invented.
 */

/** One newly created Solana pool, as returned by CoinGecko Onchain API. */
export interface PoolCandidate {
  /** Pool address on Solana (also the CoinGecko pool id suffix). */
  poolAddress: string;
  /** Pool display name, e.g. "MONY / SOL". */
  name: string;
  /** Base token mint address on Solana. */
  baseMint: string;
  /** Base token symbol (may be "[invalid]" for fresh unverified tokens). */
  baseSymbol: string;
  /** Base token name. */
  baseName: string;
  /** Quote token symbol, normally "SOL". */
  quoteSymbol: string;
  /** Base token price in USD (string from the API, kept as number here). */
  priceUsd: number;
  /** Fully diluted valuation in USD, when the API reports one. */
  fdvUsd: number | null;
  /** 24h trading volume in USD. */
  volumeH24Usd: number;
  /** 1h / 6h trading volume in USD (volume-acceleration signal). */
  volumeH1Usd?: number;
  volumeH6Usd?: number;
  /** 24h price change in percent. */
  changeH24Pct: number;
  /** 1h price change in percent. */
  changeH1Pct: number;
  /** 5m / 6h price change in percent (multi-window momentum). */
  changeM5Pct?: number;
  changeH6Pct?: number;
  /** Liquidity reserve in USD. */
  reserveUsd: number;
  /** Number of transactions in the last 24h. */
  txnsH24: number;
  /** Buy/sell split — buy pressure is a core long-tail signal. */
  buysH24?: number;
  sellsH24?: number;
  buysH1?: number;
  sellsH1?: number;
  buyersH24?: number;
  sellersH24?: number;
  /** When the pool was created (ISO string from the API). */
  createdAt: string;
  /** DEX the pool lives on, when reported. */
  dex: string | null;
}

/** Deterministic score for one pool. Pure function of the pool data. */
export interface ScoredPool {
  pool: PoolCandidate;
  /** 0–100 composite score. */
  score: number;
  /** WATCH (>=70), RESEARCH (45–69), AVOID (<45). */
  label: "WATCH" | "RESEARCH" | "AVOID";
  /** Human-readable risk notes derived from the data. */
  flags: string[];
  /** Suggested next action for the user. */
  action: string;
  /** Score components, so a judge can audit the math. */
  parts: {
    momentum: number;
    volume: number;
    liquidity: number;
    activity: number;
    buyPressure: number;
    freshness: number;
    penalties: number;
  };
  /** Buys as a share of 24h transactions, 0..1, when CoinGecko reports it. */
  buyShareH24: number | null;
}

/** SOL market context from CoinGecko. */
export interface SolContext {
  priceUsd: number;
  change24hPct: number;
}

/** Read-only wallet snapshot from Solana RPC. */
export interface WalletSnapshot {
  address: string;
  slot: number;
  solBalance: number;
  solValueUsd: number | null;
  tokenAccounts: Array<{
    mint: string;
    uiAmount: number;
    decimals: number;
  }>;
}

/** Read-only Jupiter swap quote (no transaction is built or signed). */
export interface SwapQuote {
  /** Token mint quoted. */
  mint: string;
  /** SOL spent, in lamports. */
  inLamports: number;
  /** Tokens received (raw units). */
  outAmount: string;
  /** Price impact in percent. */
  priceImpactPct: number;
  /** Number of route steps Jupiter found. */
  routeSteps: number;
  /** True when Jupiter returned a usable route. */
  ok: boolean;
  /** Error text when no route exists (e.g. token not routed yet). */
  error?: string;
}

/**
 * On-chain mint safety, read directly from Solana RPC (getMultipleAccounts,
 * jsonParsed). This is the rug-risk layer CoinGecko data alone cannot see:
 * a live freeze authority can freeze holders' accounts, a live mint
 * authority can inflate supply at will.
 */
export interface MintSafety {
  mint: string;
  /** SPL Token or Token-2022 program that owns the mint account. */
  program: "spl-token" | "token-2022" | "unknown";
  decimals: number | null;
  /** Raw supply string from the mint account. */
  supply: string | null;
  /** Null = renounced (nobody can mint more). */
  mintAuthority: string | null;
  /** Null = renounced (nobody can freeze holder accounts). */
  freezeAuthority: string | null;
  isInitialized: boolean;
  /** Token-2022 extension names present on the mint (empty for SPL Token). */
  extensions: string[];
  risk: "low" | "medium" | "high" | "unknown";
  notes: string[];
}

/**
 * The agent's decision for one token: the deterministic score is only an
 * input. The verdict also weighs mint safety, Jupiter price impact /
 * routability, trending overlap, and what the wallet can actually afford —
 * with the reasoning spelled out so a human can audit or override it.
 */
export interface AgentDecision {
  mint: string;
  symbol: string;
  score: number;
  /** Final verdict after safety/execution checks (may differ from score label). */
  verdict: "WATCH" | "RESEARCH" | "AVOID";
  confidence: "high" | "medium" | "low";
  reasons: string[];
  blockers: string[];
  /** Suggested maximum position in SOL (0 = watch only). Never an order. */
  maxPositionSol: number;
  /** What would change this decision on the next run. */
  nextCheck: string;
}

/** Full structured output of one scout run. */
export interface ScoutReport {
  generatedAtUtc: string;
  dataSources: string[];
  sol: SolContext | null;
  wallet: WalletSnapshot | null;
  poolsScanned: number;
  /** Duplicate pools for an already-ranked mint that were collapsed. */
  duplicatesRemoved: number;
  keyMode: "no-key" | "demo-key";
  ranked: ScoredPool[];
  quotes: Record<string, SwapQuote>;
  /** Mint safety per ranked token mint (Solana RPC). */
  safety: Record<string, MintSafety>;
  /** Agent decision per ranked token mint. */
  decisions: Record<string, AgentDecision>;
  /** Mints also present in CoinGecko trending_pools (demo-key mode). */
  trendingMints: string[];
}
