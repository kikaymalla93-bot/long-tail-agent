/**
 * Jupiter quote client for Long Tail Scout.
 *
 * GET https://api.jup.ag/swap/v1/quote — public, no API key.
 * A quote is READ-ONLY: it only prices a hypothetical swap, it never
 * builds a transaction and never signs anything. The scout uses it to show
 * what executing an action on a top token would actually cost (output
 * amount + price impact) before the user decides anything themselves.
 */

import type { SwapQuote } from "./types.js";

export const SOL_MINT = "So11111111111111111111111111111111111111112";

/** Quote swapping `lamports` of SOL for `outputMint`. Null route on failure. */
export async function getSwapQuote(
  outputMint: string,
  lamports: number,
  slippageBps = 50,
): Promise<SwapQuote> {
  const url =
    `https://api.jup.ag/swap/v1/quote?inputMint=${SOL_MINT}` +
    `&outputMint=${encodeURIComponent(outputMint)}` +
    `&amount=${lamports}&slippageBps=${slippageBps}`;
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) {
      return {
        mint: outputMint,
        inLamports: lamports,
        outAmount: "0",
        priceImpactPct: 0,
        routeSteps: 0,
        ok: false,
        error: `Jupiter HTTP ${res.status} (no route yet for this token)`,
      };
    }
    const data = (await res.json()) as {
      outAmount?: string;
      priceImpactPct?: string;
      routePlan?: unknown[];
    };
    return {
      mint: outputMint,
      inLamports: lamports,
      outAmount: data.outAmount ?? "0",
      priceImpactPct: Number(data.priceImpactPct ?? 0),
      routeSteps: data.routePlan?.length ?? 0,
      ok: true,
    };
  } catch (err) {
    return {
      mint: outputMint,
      inLamports: lamports,
      outAmount: "0",
      priceImpactPct: 0,
      routeSteps: 0,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
