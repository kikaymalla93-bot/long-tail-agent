/**
 * CoinGecko API client for Long Tail Scout.
 *
 * How CoinGecko API is used (see README for the full section):
 *  - GET /onchain/networks/solana/new_pools — the long-tail source. Works
 *    WITHOUT an API key; returns the newest Solana pools with price, FDV,
 *    24h volume, price changes, reserves and transaction counts.
 *  - GET /simple/price?ids=solana — SOL price + 24h change. Works keyless.
 *  - GET /onchain/networks/solana/trending_pools — ONLY when a free Demo
 *    API key is configured (the endpoint returns 401 without one).
 *
 * No key is ever written to the repo. Calls are polite: one request at a
 * time, ~1s apart, with retry + exponential backoff on 429/5xx.
 * Data: CoinGecko API (https://www.coingecko.com/en/api).
 */

import type { PoolCandidate, SolContext } from "./types.js";

const USER_AGENT = "long-tail-scout/1.0 (+https://github.com/kikaymalla93-bot/long-tail-scout)";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toNum(value: unknown, fallback = 0): number {
  const n = typeof value === "string" ? Number(value) : typeof value === "number" ? value : NaN;
  return Number.isFinite(n) ? n : fallback;
}

export class CoinGeckoClient {
  private readonly base: string;
  private readonly apiKey: string;

  constructor(base: string, apiKey: string) {
    this.base = base;
    this.apiKey = apiKey;
  }

  get keyMode(): "no-key" | "demo-key" {
    return this.apiKey ? "demo-key" : "no-key";
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    };
    if (this.apiKey) h["x-cg-demo-api-key"] = this.apiKey;
    return h;
  }

  /** GET with retries on 429 / 5xx. Returns parsed JSON or throws. */
  private async getJson(path: string): Promise<unknown> {
    let lastError: Error | null = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const res = await fetch(`${this.base}${path}`, { headers: this.headers() });
        if (res.status === 429 || res.status >= 500) {
          lastError = new Error(`CoinGecko HTTP ${res.status} on ${path}`);
          await sleep(1000 * 2 ** attempt);
          continue;
        }
        if (!res.ok) {
          const body = await res.text();
          throw new Error(`CoinGecko HTTP ${res.status} on ${path}: ${body.slice(0, 200)}`);
        }
        return (await res.json()) as unknown;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        await sleep(1000 * 2 ** attempt);
      }
    }
    throw lastError ?? new Error(`CoinGecko request failed: ${path}`);
  }

  /** Shared parser for CoinGecko onchain pool list responses. */
  private parsePools(data: {
    data?: Array<Record<string, unknown>>;
    included?: Array<{ id: string; type: string; attributes: Record<string, unknown> }>;
  }): PoolCandidate[] {
    const out: PoolCandidate[] = [];
    const tokens = new Map<string, Record<string, unknown>>();
    for (const inc of data.included ?? []) {
      if (inc.type === "token") tokens.set(inc.id, inc.attributes);
    }
    for (const row of data.data ?? []) {
      const attr = (row.attributes ?? {}) as Record<string, unknown>;
      const rel = (row.relationships ?? {}) as Record<string, { data?: { id?: string } }>;
      const baseId = rel.base_token?.data?.id ?? "";
      const base = tokens.get(baseId) ?? {};
      const poolAddress = String(attr.address ?? "");
      if (!poolAddress) continue;
      const txns = (attr.transactions ?? {}) as Record<string, { buys?: number; sells?: number }>;
      const vol = (attr.volume_usd ?? {}) as Record<string, string>;
      const chg = (attr.price_change_percentage ?? {}) as Record<string, string>;
      out.push({
        poolAddress,
        name: String(attr.name ?? "unknown"),
        baseMint: baseId.replace(/^solana_/, ""),
        baseSymbol: String(base.symbol ?? "?"),
        baseName: String(base.name ?? "?"),
        quoteSymbol: "SOL",
        priceUsd: toNum(attr.base_token_price_usd),
        fdvUsd:
          attr.fdv_usd === null || attr.fdv_usd === undefined ? null : toNum(attr.fdv_usd),
        volumeH24Usd: toNum(vol.h24),
        changeH24Pct: toNum(chg.h24),
        changeH1Pct: toNum(chg.h1),
        reserveUsd: toNum(attr.reserve_in_usd),
        txnsH24: (txns.h24?.buys ?? 0) + (txns.h24?.sells ?? 0),
        createdAt: String(attr.pool_created_at ?? ""),
        dex: null,
      });
    }
    return out;
  }

  /** Newest Solana pools, newest first. Works without an API key. */
  async getNewPools(pages: number): Promise<PoolCandidate[]> {
    const out: PoolCandidate[] = [];
    const seen = new Set<string>();
    for (let page = 1; page <= pages; page++) {
      const data = (await this.getJson(
        `/onchain/networks/solana/new_pools?include=base_token,quote_token,dex&page=${page}`,
      )) as {
        data?: Array<Record<string, unknown>>;
        included?: Array<{ id: string; type: string; attributes: Record<string, unknown> }>;
      };
      for (const pool of this.parsePools(data)) {
        if (seen.has(pool.poolAddress)) continue;
        seen.add(pool.poolAddress);
        out.push(pool);
      }
      if (page < pages) await sleep(1100); // stay polite under the Demo rate limit
    }
    return out;
  }

  /** Trending Solana pools. Only available with a Demo API key; null otherwise. */
  async getTrendingPools(): Promise<PoolCandidate[] | null> {
    if (!this.apiKey) return null;
    try {
      const data = (await this.getJson(
        `/onchain/networks/solana/trending_pools?include=base_token,quote_token,dex&page=1`,
      )) as {
        data?: Array<Record<string, unknown>>;
        included?: Array<{ id: string; type: string; attributes: Record<string, unknown> }>;
      };
      return this.parsePools(data);
    } catch {
      return null;
    }
  }

  /** SOL price in USD + 24h change. Works without an API key. */
  async getSolPrice(): Promise<SolContext> {
    const data = (await this.getJson(
      `/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true`,
    )) as { solana?: { usd?: number; usd_24h_change?: number } };
    return {
      priceUsd: data.solana?.usd ?? 0,
      change24hPct: data.solana?.usd_24h_change ?? 0,
    };
  }
}
