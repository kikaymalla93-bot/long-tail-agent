# Long Tail Scout — Solana Long-Tail Research Report

Generated: 2026-12-08T13:33:33.517Z (UTC) / 2026-12-08 20:33:33 (WIB)
Mode: CoinGecko no-key (public endpoints only)
Sources: CoinGecko API — onchain new_pools (Solana) · CoinGecko API — simple/price (SOL) · Solana JSON-RPC — getBalance, getTokenAccountsByOwner, getSlot, getMultipleAccounts (mint safety) · Jupiter Swap API — v1 quote (read-only)
Scanned 39 newest pools (1 duplicate-mint pools collapsed).

> This report is research, not financial advice. New Solana tokens are
> extremely volatile and many go to zero. Always verify before acting.

## SOL market context

- SOL price: **$59.94** (-2.1% in 24h)
- _Data: CoinGecko API — https://www.coingecko.com/en/api (simple/price endpoint)._

## Wallet snapshot (read-only)

- Address: `2D3uPQs8kXWztneZANqtb4TxJGoXPGNarDwgZNyPbEZC`
- SOL balance: **0 SOL** (≈ $0)
- SPL + Token-2022 accounts: none
- Holds none of the current watchlist tokens.
- Slot: 479,010,181
- _Data: Solana JSON-RPC (getBalance, getTokenAccountsByOwner, getSlot). Read-only; no private key is used._

## Watchlist — top 10 newly launched Solana tokens

Ranked by the deterministic Long Tail score v2 (multi-window momentum + volume level/acceleration + liquidity + activity + buy pressure + freshness, minus risk penalties). Verdict is the agent decision after mint-safety and execution checks. Data: CoinGecko Onchain API (new pools) + Solana RPC (mint safety).

| # | Token | DEX | Price | 24h | Buy% | Vol 24h | Reserve | Score | Safety | Verdict |
|---|-------|-----|-------|-----|------|---------|---------|-------|--------|---------|
| 1 | **XENA** (Schrödinger's Cat) | Pump.fun | $0.000005151412 | +117.6% | 62% | $3,259.33 | $3,253.96 | **66.7** | low | RESEARCH |
| 2 | **Roth** (RothSol) | PumpSwap | $0.000012546984 | +10.1% | 92% | $2,256.89 | $21,716.77 | **63.6** | low | RESEARCH |
| 3 | **Bird** (Birdcoin) | Pump.fun | $0.00000316476 | +56.1% | 58% | $1,937.94 | $2,243.35 | **59.7** | low | RESEARCH |
| 4 | **GTA6** (GTA VI) | PumpSwap | $0.000043985193 | -0.0% | 73% | $9,551.39 | $80,038.39 | **59.1** | low | RESEARCH |
| 5 | **CLDF** (CloudFlare Stonk) | Raydium Launchlab | $0.000002877116 | +27.8% | 52% | $1,656.14 | $3,145.6 | **54.3** | low | RESEARCH |
| 6 | **CHILLPUP** (Just a chill pup) | Pump.fun | $0.00000331355 | -1.8% | 57% | $3,273.38 | $2,526.78 | **50.1** | low | RESEARCH |
| 7 | **pruple** (purple) | Pump.fun | $0.000003671208 | +118.2% | 70% | $19.05 | $2,905.31 | **49.8** | low | RESEARCH |
| 8 | **Kimchi** (Aura Final Boss) | Meteora DBC | $0.000024260174 | -0.0% | 100% | $855.14 | $24,090.72 | **49.2** | low | RESEARCH |
| 9 | **CHILLPUP** (Just a chill pup) | Meteora DAMM V2 | $0.000007107589 | +4.8% | 67% | $430.06 | $11,694.66 | **44.2** | low | AVOID |
| 10 | **Bird** (Birdcoin) | Pump.fun | $0.000003148319 | +1.0% | 42% | $1,760.36 | $2,496.91 | **42.9** | low | AVOID |

- _Data: CoinGecko API — https://www.coingecko.com/en/api (onchain new_pools endpoint); safety: Solana RPC getMultipleAccounts._

## Deep dive + agent decision — top 3

###  XENA — Schrödinger's Cat

- Pool: `H7yTcgdtgktKmVDyi9JJAnvaUQb7NPqrucRWmBSnqaMu` (2m old, Pump.fun) · [Solscan pool](https://solscan.io/account/H7yTcgdtgktKmVDyi9JJAnvaUQb7NPqrucRWmBSnqaMu) · [Solscan mint](https://solscan.io/token/DeVocHz4Ycwopu1AqiQwJBQGrUpndJt86zwNZpeZpump)
- Price: $0.000005151412 · 5m +117.6% · 1h +117.6% · 6h +117.6% · 24h +117.6%
- Volume: 1h $3,259.33 · 6h $3,259.33 · 24h $3,259.33 · 94 txns (58 buys / 36 sells) · Reserve: $3,253.96
- FDV: $5,376.22
- Score: **66.7/100** (momentum 21.1 · volume 13 · liquidity 11.1 · activity 4.7 · buy pressure 8.8 · freshness 8 · penalties 0)
- ⚠️ Overheated: +118% in 5 minutes
- ⚠️ Volume accelerating: 100% of 24h volume in the last hour
- Mint safety (Solana RPC): risk **low**, program token-2022, decimals 6, mint authority renounced, freeze authority renounced.
- Jupiter quote (read-only): 0.1 SOL → 2,710,857 XENA, price impact 0.0121%, 1 route step(s).
- **Agent decision: RESEARCH** (confidence high, max position guardrail 0 SOL)
  - ✓ CoinGecko score 66.7/100 (momentum 21.1, volume 13, liquidity 11.1, buy pressure 8.8).
  - ✓ 62% of 24h transactions are buys (58 buys / 36 sells).
  - ✓ Mint + freeze authority renounced on-chain.
  - ✓ Jupiter routes it with 0.0121% price impact at 0.1 SOL.
  - ✓ Wallet holds 0 SOL — watch only, no position possible.
  - Next check: Re-run in 1h: upgrade needs rising h1 volume share plus a Jupiter route with <2% impact.
- Suggested action: Riset lebih lanjut — tunggu konfirmasi volume sebelum bertindak.
- _Data: CoinGecko API — https://www.coingecko.com/en/api; safety: Solana RPC; quote: Jupiter Swap API (api.jup.ag). Read-only, no transaction._

###  Roth — RothSol

- Pool: `8uF5SU3kQNUamCKBiXurNGcFXcHoLANGuxK1EmzanCyY` (3m old, PumpSwap) · [Solscan pool](https://solscan.io/account/8uF5SU3kQNUamCKBiXurNGcFXcHoLANGuxK1EmzanCyY) · [Solscan mint](https://solscan.io/token/2JKFkMhvPiB6zWzDexxrbMXZgPRhNCiL6fH8ELXzXLuh)
- Price: $0.000012546984 · 5m +10.1% · 1h +10.1% · 6h +10.1% · 24h +10.1%
- Volume: 1h $2,256.89 · 6h $2,256.89 · 24h $2,256.89 · 128 txns (118 buys / 10 sells) · Reserve: $21,716.77
- FDV: $12,358.28
- Score: **63.6/100** (momentum 10 · volume 12.5 · liquidity 14.7 · activity 6.4 · buy pressure 12 · freshness 8 · penalties 0)
- ⚠️ Volume accelerating: 100% of 24h volume in the last hour
- ⚠️ Buy pressure: 92% of 24h txns are buys
- Mint safety (Solana RPC): risk **low**, program token-2022, decimals 6, mint authority renounced, freeze authority renounced.
- Jupiter quote (read-only): 0.1 SOL → 442,476 Roth, price impact 0.0000%, 1 route step(s).
- **Agent decision: RESEARCH** (confidence high, max position guardrail 0 SOL)
  - ✓ CoinGecko score 63.6/100 (momentum 10, volume 12.5, liquidity 14.7, buy pressure 12).
  - ✓ 92% of 24h transactions are buys (118 buys / 10 sells).
  - ✓ Mint + freeze authority renounced on-chain.
  - ✓ Jupiter routes it with 0.0000% price impact at 0.1 SOL.
  - ✓ Wallet holds 0 SOL — watch only, no position possible.
  - Next check: Re-run in 1h: upgrade needs rising h1 volume share plus a Jupiter route with <2% impact.
- Suggested action: Riset lebih lanjut — tunggu konfirmasi volume sebelum bertindak.
- _Data: CoinGecko API — https://www.coingecko.com/en/api; safety: Solana RPC; quote: Jupiter Swap API (api.jup.ag). Read-only, no transaction._

###  Bird — Birdcoin

- Pool: `AUFvonZDZmknnmugT1fi613xVk6JyiaaNbrZ6LM7wbdW` (3m old, Pump.fun) · [Solscan pool](https://solscan.io/account/AUFvonZDZmknnmugT1fi613xVk6JyiaaNbrZ6LM7wbdW) · [Solscan mint](https://solscan.io/token/EvoWsoCT3sYgc9PUKnhhMUdsndbAC89SrsMJMUsEpump)
- Price: $0.00000316476 · 5m +56.1% · 1h +56.1% · 6h +56.1% · 24h +56.1%
- Volume: 1h $1,937.94 · 6h $1,937.94 · 24h $1,937.94 · 73 txns (42 buys / 31 sells) · Reserve: $2,243.35
- FDV: $3,120.68
- Score: **59.7/100** (momentum 17.7 · volume 12.2 · liquidity 10.3 · activity 3.7 · buy pressure 7.8 · freshness 8 · penalties 0)
- ⚠️ Overheated: +56% in 5 minutes
- ⚠️ Volume accelerating: 100% of 24h volume in the last hour
- Mint safety (Solana RPC): risk **low**, program token-2022, decimals 6, mint authority renounced, freeze authority renounced.
- Jupiter quote (read-only): 0.1 SOL → 1,815,587 Bird, price impact 0.0082%, 1 route step(s).
- **Agent decision: RESEARCH** (confidence high, max position guardrail 0 SOL)
  - ✓ CoinGecko score 59.7/100 (momentum 17.7, volume 12.2, liquidity 10.3, buy pressure 7.8).
  - ✓ 58% of 24h transactions are buys (42 buys / 31 sells).
  - ✓ Mint + freeze authority renounced on-chain.
  - ✓ Jupiter routes it with 0.0082% price impact at 0.1 SOL.
  - ✓ Wallet holds 0 SOL — watch only, no position possible.
  - Next check: Re-run in 1h: upgrade needs rising h1 volume share plus a Jupiter route with <2% impact.
- Suggested action: Riset lebih lanjut — tunggu konfirmasi volume sebelum bertindak.
- _Data: CoinGecko API — https://www.coingecko.com/en/api; safety: Solana RPC; quote: Jupiter Swap API (api.jup.ag). Read-only, no transaction._

## Methodology

1. Fetch the newest Solana pools from CoinGecko Onchain API (new_pools); in demo-key mode also cross-check trending_pools.
2. Score each pool 0–100 with a pure, deterministic function (multi-window momentum, volume acceleration, buy pressure — see src/scoring.ts); collapse duplicate mints.
3. Read every ranked mint account on-chain (Solana RPC getMultipleAccounts): mint/freeze authority, supply, decimals, Token-2022.
4. Enrich the top 3 with a read-only Jupiter swap quote; read the configured wallet (SOL + SPL + Token-2022) via public Solana RPC.
5. Decision engine (src/decision.ts) combines score + safety + price impact + wallet into a verdict with reasons, blockers and a position guardrail.
6. Save the raw snapshot to output/snapshot.json so any report can be reproduced byte-identically with `npm start -- --from-snapshot output/snapshot.json`.

---
_Data: CoinGecko API — https://www.coingecko.com/en/api. This tool is not affiliated with CoinGecko, Solana, or Jupiter._
