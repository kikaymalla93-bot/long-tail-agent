/**
 * Read-only Solana RPC client for Long Tail Scout.
 *
 * Only read calls are used: getBalance, getTokenAccountsByOwner, getSlot,
 * and getMultipleAccounts (mint safety). No private key is ever needed,
 * asked for, or stored. The wallet address is a public on-chain address
 * (see WALLET_ADDRESS in .env.example).
 *
 * The mint-safety read is the Solana layer CoinGecko cannot provide: it
 * checks each ranked token's mint account directly on-chain — whether
 * mint authority (can inflate supply) and freeze authority (can freeze
 * holder accounts) have been renounced, plus supply, decimals, and
 * whether the mint lives on SPL Token or Token-2022.
 */

import type { MintSafety, WalletSnapshot } from "./types.js";

const LAMPORTS_PER_SOL = 1_000_000_000;
const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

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

interface TokenAccountRow {
  account: {
    data: {
      parsed: { info: { mint: string; tokenAmount: { uiAmount: number; decimals: number } } };
    };
  };
}

async function tokenAccounts(
  rpcUrl: string,
  address: string,
  programId: string,
): Promise<WalletSnapshot["tokenAccounts"]> {
  const accounts = await rpcCall<{ value: TokenAccountRow[] }>(
    rpcUrl,
    "getTokenAccountsByOwner",
    [address, { programId }, { encoding: "jsonParsed" }],
  );
  return accounts.value.map((a) => ({
    mint: a.account.data.parsed.info.mint,
    uiAmount: a.account.data.parsed.info.tokenAmount.uiAmount,
    decimals: a.account.data.parsed.info.tokenAmount.decimals,
  }));
}

/**
 * Read-only wallet snapshot: SOL balance + SPL token accounts.
 * Both token programs are read — many new Solana launches use Token-2022,
 * which a Token-program-only query silently misses.
 */
export async function getWalletSnapshot(
  rpcUrl: string,
  address: string,
  solPriceUsd: number | null,
): Promise<WalletSnapshot> {
  // Note: getSlot returns a bare number as `result`, unlike getBalance
  // which returns { context, value }.
  const slot = await rpcCall<number>(rpcUrl, "getSlot", []);
  const balance = await rpcCall<{ value: number }>(rpcUrl, "getBalance", [address]);
  const [spl, token2022] = await Promise.all([
    tokenAccounts(rpcUrl, address, TOKEN_PROGRAM_ID),
    tokenAccounts(rpcUrl, address, TOKEN_2022_PROGRAM_ID).catch(
      () => [] as WalletSnapshot["tokenAccounts"],
    ),
  ]);

  const solBalance = balance.value / LAMPORTS_PER_SOL;
  return {
    address,
    slot,
    solBalance,
    solValueUsd: solPriceUsd !== null ? Math.round(solBalance * solPriceUsd * 100) / 100 : null,
    tokenAccounts: [...spl, ...token2022],
  };
}

interface MintAccountRow {
  owner?: string;
  data?: {
    parsed?: {
      type?: string;
      info?: {
        decimals?: number;
        supply?: string;
        mintAuthority?: string | null;
        freezeAuthority?: string | null;
        isInitialized?: boolean;
        extensions?: Array<{ extension?: string }>;
      };
    };
  };
}

/**
 * Mint safety for a batch of mints in ONE getMultipleAccounts call.
 * A mint that cannot be read comes back risk "unknown" — never guessed.
 */
export async function getMintSafety(
  rpcUrl: string,
  mints: string[],
): Promise<Record<string, MintSafety>> {
  const out: Record<string, MintSafety> = {};
  const unique = [...new Set(mints.filter(Boolean))];
  if (unique.length === 0) return out;

  const result = await rpcCall<{ value: Array<MintAccountRow | null> }>(
    rpcUrl,
    "getMultipleAccounts",
    [unique, { encoding: "jsonParsed" }],
  );

  unique.forEach((mint, i) => {
    const row = result.value[i];
    const info = row?.data?.parsed?.info;
    if (!row || !info) {
      out[mint] = {
        mint,
        program: "unknown",
        decimals: null,
        supply: null,
        mintAuthority: null,
        freezeAuthority: null,
        isInitialized: false,
        extensions: [],
        risk: "unknown",
        notes: ["Mint account could not be read on-chain — treat as unverified."],
      };
      return;
    }
    const program =
      row.owner === TOKEN_2022_PROGRAM_ID
        ? "token-2022"
        : row.owner === TOKEN_PROGRAM_ID
          ? "spl-token"
          : "unknown";
    const mintAuthority = info.mintAuthority ?? null;
    const freezeAuthority = info.freezeAuthority ?? null;
    const notes: string[] = [];
    let risk: MintSafety["risk"] = "low";
    if (freezeAuthority) {
      risk = "high";
      notes.push("Freeze authority is LIVE — holder accounts can be frozen.");
    }
    if (mintAuthority) {
      if (risk !== "high") risk = "medium";
      notes.push("Mint authority is LIVE — supply can be inflated at will.");
    }
    if (!mintAuthority && !freezeAuthority) {
      notes.push("Mint + freeze authority renounced.");
    }
    const extensions = (info.extensions ?? [])
      .map((e) => e.extension ?? "")
      .filter(Boolean);
    // Token-2022 extensions that can tax, block or seize transfers.
    const dangerous = extensions.filter((e) =>
      ["transferFeeConfig", "transferHook", "permanentDelegate", "defaultAccountState"].includes(e),
    );
    if (dangerous.length > 0) {
      risk = "high";
      notes.push(
        `Dangerous Token-2022 extension(s): ${dangerous.join(", ")} — transfers can be taxed, hooked or seized.`,
      );
    } else if (program === "token-2022") {
      notes.push(
        extensions.length > 0
          ? `Token-2022 mint, benign extensions only (${extensions.join(", ")}).`
          : "Token-2022 mint, no extensions.",
      );
    }
    out[mint] = {
      mint,
      program,
      decimals: info.decimals ?? null,
      supply: info.supply ?? null,
      mintAuthority,
      freezeAuthority,
      isInitialized: info.isInitialized ?? false,
      extensions,
      risk,
      notes,
    };
  });
  return out;
}
