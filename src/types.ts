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
  /** 24h price change in percent. */
  changeH24Pct: number;
  /** 1h price change in percent. */
  changeH1Pct: number;
  /** Liquidity reserve in USD. */
  reserveUsd: number;
  /** Number of transactions in the last 24h. */
  txnsH24: number;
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
    freshness: number;
    penalties: number;
  };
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

/** Full structured output of one scout run. */
export interface ScoutReport {
  generatedAtUtc: string;
  dataSources: string[];
  sol: SolContext | null;
  wallet: WalletSnapshot | null;
  poolsScanned: number;
  keyMode: "no-key" | "demo-key";
  ranked: ScoredPool[];
  quotes: Record<string, SwapQuote>;
}
