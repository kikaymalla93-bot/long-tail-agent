/**
 * Read-only Solana RPC client for Long Tail Scout.
 *
 * Only read calls are used: getBalance, getTokenAccountsByOwner, getSlot.
 * No private key is ever needed, asked for, or stored. The wallet address
 * is a public on-chain address (see WALLET_ADDRESS in .env.example).
 */

import type { WalletSnapshot } from "./types.js";

const LAMPORTS_PER_SOL = 1_000_000_000;
const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

async function rpcCall<T>(url: string, method: string, params: unknown[]): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`Solana RPC HTTP ${res.status} on ${method}`);
  const data = (await res.json()) as { result?: T; error?: { message?: string } };
  if (data.error) throw new Error(`Solana RPC ${method}: ${data.error.message ?? "unknown error"}`);
  return data.result as T;
}

/** Read-only wallet snapshot: SOL balance + SPL token accounts. */
export async function getWalletSnapshot(
  rpcUrl: string,
  address: string,
  solPriceUsd: number | null,
): Promise<WalletSnapshot> {
  // Note: getSlot returns a bare number as `result`, unlike getBalance
  // which returns { context, value }.
  const slot = await rpcCall<number>(rpcUrl, "getSlot", []);
  const balance = await rpcCall<{ value: number }>(rpcUrl, "getBalance", [address]);
  const accounts = await rpcCall<{
    value: Array<{
      account: {
        data: {
          parsed: { info: { mint: string; tokenAmount: { uiAmount: number; decimals: number } } };
        };
      };
    }>;
  }>(rpcUrl, "getTokenAccountsByOwner", [
    address,
    { programId: TOKEN_PROGRAM_ID },
    { encoding: "jsonParsed" },
  ]);

  const solBalance = balance.value / LAMPORTS_PER_SOL;
  return {
    address,
    slot,
    solBalance,
    solValueUsd: solPriceUsd !== null ? Math.round(solBalance * solPriceUsd * 100) / 100 : null,
    tokenAccounts: accounts.value.map((a) => ({
      mint: a.account.data.parsed.info.mint,
      uiAmount: a.account.data.parsed.info.tokenAmount.uiAmount,
      decimals: a.account.data.parsed.info.tokenAmount.decimals,
    })),
  };
}
