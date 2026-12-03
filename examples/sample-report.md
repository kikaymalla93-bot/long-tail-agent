# Long Tail Scout — Solana Long-Tail Research Report

Generated: 2026-12-03T05:28:17.787Z (UTC) / 2026-12-03 12:28:17 (WIB)
Mode: CoinGecko no-key (public endpoints only)
Sources: CoinGecko API — onchain new_pools (Solana) · CoinGecko API — simple/price (SOL) · Solana JSON-RPC — getBalance, getTokenAccountsByOwner, getSlot · Jupiter Swap API — v1 quote (read-only)

> This report is research, not financial advice. New Solana tokens are
> extremely volatile and many go to zero. Always verify before acting.

## SOL market context

- SOL price: **$69.34** (-4.4% in 24h)
- _Data: CoinGecko API — https://www.coingecko.com/en/api (simple/price endpoint)._

## Wallet snapshot (read-only)

- Address: `2D3uPQs8kXWztneZANqtb4TxJGoXPGNarDwgZNyPbEZC`
- SOL balance: **0 SOL** (≈ $0)
- SPL token accounts: none
- Slot: 476,853,645
- _Data: Solana JSON-RPC (getBalance, getTokenAccountsByOwner, getSlot). Read-only; no private key is used._

## Watchlist — top 10 newly launched Solana tokens

Ranked by the deterministic Long Tail score (momentum + volume + liquidity + activity + freshness, minus risk penalties). Data: CoinGecko Onchain API (new pools).

| # | Token | Price | 24h | Vol 24h | Reserve | Score | Verdict |
|---|-------|-------|-----|---------|---------|-------|---------|
| 1 | **ONE** (ONE MEME) | $0.000075503739 | +2.0% | $302,763.9 | $111,902.38 | **71.3** | WATCH |
| 2 | **JETPACK** (Jetpack Wallet) | $0.000007723218 | +113.2% | $10,845.47 | $3,968.13 | **70.3** | WATCH |
| 3 | **PQC** (Post-Quantum Cat) | $0.000123934449 | +22.0% | $4,219.34 | $119,780.79 | **59.9** | RESEARCH |
| 4 | **1** (1 coin for everyone) | $0.000004683361 | +30.9% | $5,092.29 | $2,908.45 | **59.4** | RESEARCH |
| 5 | **PAI** (Post AI Inu) | $0.00000248561 | +34.9% | $3,330.18 | $2,727.72 | **54.3** | RESEARCH |
| 6 | **34%** (34percent) | $0.000002939994 | +49.0% | $256.58 | $2,276.31 | **47.4** | RESEARCH |
| 7 | **QUNATUMMAS** (Quantummas) | $0.000002001766 | +21.9% | $1,609.16 | $1,562.79 | **46.6** | RESEARCH |
| 8 | **RICK** (Gucci Rick) | $0.000003109639 | +57.3% | $118.96 | $2,429.96 | **45.9** | RESEARCH |
| 9 | **MrBeast** (MrBeast) | $0.000002649739 | +17.8% | $365.25 | $2,043.57 | **44.4** | AVOID |
| 10 | **DOOB** (DOOBIE) | $0.000002631607 | +35.0% | $58.89 | $2,077.62 | **42.7** | AVOID |

- _Data: CoinGecko API — https://www.coingecko.com/en/api (onchain new_pools endpoint)._

## Deep dive — top 3

### ⭐ ONE — ONE MEME

- Pool: `6er2nYrr3tgEwYELd5wcEoxt184ow3MyAK5J3kqG69F4` (3m old)
- Price: $0.000075503739 · 24h +2.0% · 1h +2.0%
- Volume 24h: $302,763.9 · 571 txns · Reserve: $111,902.38
- FDV: not reported yet
- Score: **71.3/100** (momentum 8.7 · volume 22.4 · liquidity 20.2 · activity 10 · freshness 10 · penalties 0)
- ⚠️ FDV not reported by CoinGecko yet
- Suggested action: Pantau ketat — cek kuote swap Jupiter di bawah, lalu putuskan sendiri.
- Jupiter quote (read-only): 0.1 SOL → 92,890,064,633 ONE (raw units), price impact 0.0000%, 1 route step(s).
- _Data: CoinGecko API — https://www.coingecko.com/en/api; quote: Jupiter Swap API (api.jup.ag). Read-only quote, no transaction._

### ⭐ JETPACK — Jetpack Wallet

- Pool: `F4o6xJKE2dYGr4vQZhpe8eAVhBbwAyuYDt4xLpsM66ao` (3m old)
- Price: $0.000007723218 · 24h +113.2% · 1h +113.2%
- Volume 24h: $10,845.47 · 259 txns · Reserve: $3,968.13
- FDV: not reported yet
- Score: **70.3/100** (momentum 22.1 · volume 15.2 · liquidity 13 · activity 10 · freshness 10 · penalties 0)
- ⚠️ FDV not reported by CoinGecko yet
- Suggested action: Pantau ketat — cek kuote swap Jupiter di bawah, lalu putuskan sendiri.
- Jupiter quote (read-only): 0.1 SOL → 898,667,192,197 JETPACK (raw units), price impact 0.0041%, 1 route step(s).
- _Data: CoinGecko API — https://www.coingecko.com/en/api; quote: Jupiter Swap API (api.jup.ag). Read-only quote, no transaction._

###  PQC — Post-Quantum Cat

- Pool: `FUp2Z7Mya2wooe2QFsy5kbMGNZrYDcNvuunU3nQbBMj6` (3m old)
- Price: $0.000123934449 · 24h +22.0% · 1h +22.0%
- Volume 24h: $4,219.34 · 24 txns · Reserve: $119,780.79
- FDV: not reported yet
- Score: **59.9/100** (momentum 15.2 · volume 13.1 · liquidity 20.4 · activity 1.2 · freshness 10 · penalties 0)
- ⚠️ FDV not reported by CoinGecko yet
- Suggested action: Riset lebih lanjut — tunggu konfirmasi volume sebelum bertindak.
- Jupiter quote: unavailable — Jupiter HTTP 400 (no route yet for this token).
- _Data: CoinGecko API — https://www.coingecko.com/en/api; quote: Jupiter Swap API (api.jup.ag). Read-only quote, no transaction._

## Methodology

1. Fetch the newest Solana pools from CoinGecko Onchain API (new_pools).
2. Score each pool 0–100 with a pure, deterministic function (see src/scoring.ts).
3. Rank, then enrich the top 3 with a read-only Jupiter swap quote.
4. Read the configured wallet (SOL + SPL accounts) via public Solana RPC.
5. Save the raw API snapshot to output/snapshot.json so any report can be reproduced with `npm start -- --from-snapshot output/snapshot.json`.

---
_Data: CoinGecko API — https://www.coingecko.com/en/api. This tool is not affiliated with CoinGecko, Solana, or Jupiter._
