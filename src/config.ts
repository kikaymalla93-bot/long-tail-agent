/**
 * Configuration for Long Tail Scout.
 *
 * Values come from environment variables (see `.env.example`). No API key
 * is required: without COINGECKO_API_KEY the scout runs in no-key mode and
 * uses only the CoinGecko endpoints that accept keyless requests.
 * No private key is ever read.
 */

export interface ScoutConfig {
  /** Optional free CoinGecko Demo API key. Empty string = no-key mode. */
  coingeckoApiKey: string;
  coingeckoBase: string;
  solanaRpcUrl: string;
  /** Public wallet address inspected read-only. */
  walletAddress: string;
  poolPages: number;
  topN: number;
  /** SOL amount used for Jupiter quotes (read-only). */
  quoteSol: number;
  outDir: string;
  /** Optional path to a saved snapshot.json to re-render deterministically. */
  fromSnapshot: string | null;
}

import * as fs from "node:fs";

/** Tiny `.env` file loader (no dependency). Lines are KEY=VALUE; # comments. */
export function loadDotEnv(path: string): void {
  try {
    if (!fs.existsSync(path)) return;
    for (const raw of fs.readFileSync(path, "utf8").split("\n")) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const value = line.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch {
    // .env is optional; environment variables alone are enough.
  }
}

function numEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function parseArgs(argv: string[]): { fromSnapshot: string | null; help: boolean } {
  let fromSnapshot: string | null = null;
  let help = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--from-snapshot" && argv[i + 1]) {
      fromSnapshot = argv[++i];
    } else if (argv[i] === "--help" || argv[i] === "-h") {
      help = true;
    }
  }
  return { fromSnapshot, help };
}

export function loadConfig(argv: string[]): ScoutConfig & { help: boolean } {
  loadDotEnv(".env");
  const { fromSnapshot, help } = parseArgs(argv);
  return {
    coingeckoApiKey: (process.env.COINGECKO_API_KEY ?? "").trim(),
    coingeckoBase: (process.env.COINGECKO_API_BASE ?? "https://api.coingecko.com/api/v3").replace(/\/$/, ""),
    solanaRpcUrl: process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com",
    walletAddress:
      process.env.WALLET_ADDRESS ?? "2D3uPQs8kXWztneZANqtb4TxJGoXPGNarDwgZNyPbEZC",
    poolPages: Math.min(5, Math.max(1, Math.round(numEnv("SCOUT_POOL_PAGES", 2)))),
    topN: Math.min(20, Math.max(1, Math.round(numEnv("SCOUT_TOP_N", 10)))),
    quoteSol: numEnv("SCOUT_QUOTE_SOL", 0.1),
    outDir: process.env.SCOUT_OUT_DIR ?? "output",
    fromSnapshot,
    help,
  };
}
