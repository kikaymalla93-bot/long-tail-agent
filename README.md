# Long Tail Scout

**Long Tail Scout** is an AI research agent for the **Long Tail: AI Agents with
CoinGecko Data** track (Superteam Earn × CoinGecko). Every run it scans the
newest long-tail tokens launched on Solana, ranks them with a deterministic
score, and publishes a research report with a watchlist and suggested actions.

No mock data, no invented numbers: every figure in the report traces back to a
live API response — CoinGecko (pools + prices), Solana RPC (wallet), Jupiter
(swap quotes). This is research, **not financial advice**. New Solana tokens
are extremely volatile and many go to zero.

## Quickstart

```bash
npm install
npm start
```

That is all. No API key is needed: the scout works fully in **no-key mode**
using the CoinGecko endpoints that accept keyless requests. The report prints
to the terminal and is saved to `output/report.md` and `output/report.json`
(the raw API snapshot is saved to `output/snapshot.json`).

Reproduce a past run without the network:

```bash
npm start -- --from-snapshot output/snapshot.json
```

Other commands:

```bash
npm run check   # TypeScript typecheck (tsc --noEmit)
npm run test    # Determinism tests for the scoring function
npm run build   # Compile to dist/
```

Requirements: Node.js 20+ (uses the global `fetch`).

## What it does

1. **Scans the long tail** — fetches the newest Solana pools from CoinGecko
   Onchain API (`new_pools`, 2 pages = 40 pools by default).
2. **Scores deterministically** — each pool gets a 0–100 score from momentum
   (24h price change), 24h volume, liquidity (USD reserve), transaction
   activity, and freshness, minus penalties for thin liquidity, sharp dumps,
   and unverified metadata. Same data → same score, every time.
3. **Ranks a watchlist** — top 10 by default, labelled `WATCH` (≥70),
   `RESEARCH` (45–69), or `AVOID` (<45), each with a suggested action.
4. **Reads the wallet (read-only)** — SOL balance + SPL token accounts of
   the configured public wallet via Solana JSON-RPC. No private key is ever
   used, asked for, or stored.
5. **Quotes the action (read-only)** — for the top 3 tokens it asks Jupiter
   for a swap quote (0.1 SOL → token) so the report shows what executing
   would actually cost: output amount and price impact. No transaction is
   built or signed.
6. **Publishes the report** — Markdown + JSON, with the data source and a
   CoinGecko attribution on every section.

## How CoinGecko API is used

| Endpoint | Used for | Key needed? |
|---|---|---|
| `GET /onchain/networks/solana/new_pools?include=base_token,quote_token,dex` | The long-tail universe: newest Solana pools with price, FDV, 24h volume, price changes (m5–h24), reserves, transaction counts, creation time | **No** — works keyless |
| `GET /simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true` | SOL price + 24h change (market context + wallet USD value) | **No** — works keyless |
| `GET /onchain/networks/solana/trending_pools` | Enrichment: trending pools, when a key is configured | **Yes** — free Demo key |

**No-key mode (default).** The scout runs end-to-end without any key. The
two endpoints above are the CoinGecko Demo API's keyless surface; the scout
stays polite (one request at a time, ~1s apart, retry with exponential
backoff on HTTP 429/5xx).

**Demo-key mode (optional).** Set `COINGECKO_API_KEY` to a free Demo API key
(get one at <https://www.coingecko.com/en/api/pricing>, sign up, no card) and
the scout additionally fetches trending pools. The key is sent only as the
`x-cg-demo-api-key` header. **Never commit a key** — put it in your local
`.env` (gitignored) or as an environment variable, never in the repo.

**Attribution.** Every place the report shows CoinGecko data carries the line
`Data: CoinGecko API — https://www.coingecko.com/en/api`, and the footer
states the tool is not affiliated with CoinGecko, Solana, or Jupiter.

## Configuration

Copy `.env.example` to `.env` and edit (all optional):

| Variable | Default | Meaning |
|---|---|---|
| `COINGECKO_API_KEY` | *(empty)* | Free Demo key; empty = no-key mode |
| `SOLANA_RPC_URL` | `https://api.mainnet-beta.solana.com` | Public Solana RPC |
| `WALLET_ADDRESS` | Kikay's Phantom wallet (public address) | Wallet inspected read-only |
| `SCOUT_POOL_PAGES` | `2` | Pages of new pools scanned (20/page) |
| `SCOUT_TOP_N` | `10` | Watchlist size |
| `SCOUT_QUOTE_SOL` | `0.1` | SOL used for Jupiter quotes |

## Scoring methodology

```
score = momentum (0–30) + volume (0–25) + liquidity (0–25)
      + activity (0–10) + freshness (0–10) − penalties (0–25)
```

- **Momentum:** 24h price change; healthy rises score well, parabolic
  spikes above +300% are capped at 24 and flagged.
- **Volume / liquidity:** log-scale of 24h volume and USD reserve
  ($10 → 0, $1M → full marks).
- **Activity:** 24h transaction count (200+ txns = full marks).
- **Freshness:** pools created within the last hour score 10, decaying with age.
- **Penalties:** reserve < $500 (−10), 24h dump worse than −50% (−10),
  thin reserve < $2,000 (−5), unverified token metadata (−5).

Labels: `WATCH` ≥ 70 · `RESEARCH` 45–69 · `AVOID` < 45. The exact math lives
in `src/scoring.ts` and is pinned by `test/scoring.test.ts`.

## Project structure

```
index.ts            Entrypoint: pipeline + CLI (--from-snapshot, --help)
src/
  config.ts         Env config + tiny .env loader (no dependency)
  coingecko.ts      CoinGecko client (new pools, SOL price, trending)
  scoring.ts        Deterministic 0–100 scoring (pure functions)
  solana.ts         Read-only Solana RPC (balance + token accounts)
  jupiter.ts        Read-only Jupiter swap quotes
  report.ts         Markdown + JSON report builders
  types.ts          Shared types
test/
  scoring.test.ts   Determinism tests (npm test)
examples/
  sample-report.md  Real report from a live run
  sample-report.json  Structured output of the same run
```

## Example output

See [`examples/sample-report.md`](examples/sample-report.md) — a real report
captured from a live run against the CoinGecko API (no key), public Solana
RPC, and Jupiter.

## Limitations (honest notes)

- Without a CoinGecko API key, `trending_pools` and single-pool/token
  lookups return HTTP 401, so the scout relies on `new_pools` — the newest
  launches, which is exactly the long tail, but it cannot enrich a pool with
  extra detail unless a free Demo key is configured.
- Many brand-new pools report `FDV: null` and unverified metadata; the scout
  flags this instead of guessing.
- Jupiter may have no route yet for a token launched minutes ago; the quote
  then reports "no route" instead of a number.
- The configured wallet may hold 0 SOL and no SPL tokens — the report shows
  that honestly rather than hiding it.

## License

MIT — Copyright (c) 2026 Haikal Raffa. See [LICENSE](LICENSE).

*Data: CoinGecko API — https://www.coingecko.com/en/api*
