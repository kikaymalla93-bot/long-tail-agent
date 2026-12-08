# Long Tail Scout

**Long Tail Scout** is an AI research agent for the **Long Tail: AI Agents with
CoinGecko Data** track (Superteam Earn × CoinGecko). Every run it scans the
newest long-tail tokens launched on Solana, ranks them with a deterministic
score, and publishes a research report with a watchlist and suggested actions.

No mock data, no invented numbers: every figure in the report traces back to a
live API response — CoinGecko (pools + prices), Solana RPC (wallet + mint
safety), Jupiter (swap quotes). The scout does not stop at a score: a
decision engine weighs mint safety, execution cost and wallet size, then
publishes a verdict with its reasons, blockers and a position guardrail.
This is research, **not financial advice**. New Solana tokens are extremely
volatile and many go to zero.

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
   Onchain API (`new_pools`, 2 pages = 40 pools by default), collapsing
   duplicate pools of the same mint. With a Demo key it also cross-checks
   `trending_pools` and marks overlaps 🔥.
2. **Scores deterministically (v2)** — each pool gets a 0–100 score from
   multi-window momentum (m5/h1/h6/h24), volume level **and acceleration**
   (last hour's share of the day), liquidity, activity, **buy pressure**
   (buys vs sells), and freshness, minus penalties for thin liquidity,
   sharp dumps, sell-dominated flow, and unverified metadata. Same data →
   same score, every time.
3. **Checks mint safety on-chain** — every ranked mint account is read
   directly via Solana RPC (`getMultipleAccounts`): live freeze authority
   (can freeze holders) and mint authority (can inflate supply), supply,
   decimals, and Token-2022 extensions (transfer-fee/hook/permanent-delegate
   are flagged as dangerous; metadata-only extensions are not).
4. **Reads the wallet (read-only)** — SOL balance + SPL **and Token-2022**
   accounts of the configured public wallet, plus whether it already holds
   any watchlist token. No private key is ever used, asked for, or stored.
5. **Quotes the action (read-only)** — for the top 3 tokens it asks Jupiter
   for a swap quote (0.1 SOL → token, shown in whole tokens using on-chain
   decimals) so the report shows what executing would actually cost. No
   transaction is built or signed.
6. **Decides, with reasons** — the decision engine combines score, mint
   safety, Jupiter routability/price impact, trending overlap and wallet
   size into a `WATCH` / `RESEARCH` / `AVOID` verdict per token, with
   plain-language reasons, blockers, a max-position guardrail
   (min of 2% of wallet and 0.5% of pool reserve) and what to check next run.
7. **Publishes the report** — Markdown + JSON, with the data source and a
   CoinGecko attribution on every section, Solscan links per pool/mint, and
   a raw snapshot that re-renders byte-identically offline.

```mermaid
flowchart LR
  CG[CoinGecko Onchain API<br/>new_pools + trending + SOL price] --> SCORE[Deterministic score v2<br/>momentum · acceleration · buy pressure]
  SCORE --> DECIDE{Decision engine<br/>verdict + reasons + guardrail}
  RPC[Solana RPC<br/>mint safety · wallet] --> DECIDE
  JUP[Jupiter quote<br/>routable? price impact?] --> DECIDE
  DECIDE --> REPORT[Report.md / .json<br/>+ reproducible snapshot]
```

## How CoinGecko API is used

| Endpoint | Used for | Key needed? |
|---|---|---|
| `GET /onchain/networks/solana/new_pools?include=base_token,quote_token,dex` | The long-tail universe: newest Solana pools with price, FDV, per-window volume (h1/h6/h24), price changes (m5–h24), reserves, buy/sell/buyer/seller counts, DEX, creation time — every field feeds the score | **No** — works keyless (allowance is intermittent; the client retries and degrades gracefully) |
| `GET /simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true` | SOL price + 24h change (market context + wallet USD value) | **No** — works keyless |
| `GET /onchain/networks/solana/trending_pools` | Enrichment: trending pools, when a key is configured | **Yes** — free Demo key |

**No-key mode (default).** The scout runs end-to-end without any key. The
two endpoints above are the CoinGecko Demo API's keyless surface; the scout
stays polite (one request at a time, ~1s apart, retry with exponential
backoff on HTTP 429/5xx).

**Demo-key mode (optional).** Set `COINGECKO_API_KEY` to a free Demo API key
(get one at <https://www.coingecko.com/en/api/pricing>, sign up, no card) and
the scout additionally fetches trending pools and marks watchlist overlaps.
The key is sent only as the `x-cg-demo-api-key` header. **Never commit a
key** — put it in your local `.env` (gitignored) or as an environment
variable, never in the repo. If the keyless allowance is exhausted the run
says so plainly and points here instead of failing silently.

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
score = momentum (0–26) + volume (0–22) + liquidity (0–22)
      + activity (0–10) + buy pressure (0–12) + freshness (0–8)
      − penalties (0–25)
```

- **Momentum:** 24h price change, confirmed or contradicted by the 1h move
  (a fading spike loses points); parabolic spikes above +300% are capped
  and flagged, as is +25% in 5 minutes (overheated).
- **Volume:** log-scale of 24h volume ($10 → 0, $1M → near full) **plus an
  acceleration bonus** when the last hour carries an outsized share of the
  day's volume (a flat day is ~4.2%; ≥25% earns the full bonus).
- **Liquidity:** log-scale of USD reserve.
- **Activity:** 24h transaction count (200+ txns = full marks).
- **Buy pressure:** buys as a share of 24h transactions, sample-gated
  (≥65% buys is flagged as strength; ≤35% is sell-dominated, −5).
- **Freshness:** pools created within the last hour score 8, decaying with age.
- **Penalties:** reserve < $500 (−10), 24h dump worse than −50% (−10),
  thin reserve < $2,000 (−5), sell-dominated flow (−5), unverified
  token metadata (−5).

Labels: `WATCH` ≥ 70 · `RESEARCH` 45–69 · `AVOID` < 45. The label is only
an input: `src/decision.ts` can downgrade it — live freeze authority or a
dangerous Token-2022 extension is a hard `AVOID`, live mint authority,
>2% Jupiter price impact or an unreadable mint downgrades one step, and
the position guardrail caps size by wallet and liquidity. The exact math
lives in `src/scoring.ts` / `src/decision.ts` and is pinned by
`test/scoring.test.ts` (determinism, buy pressure, acceleration, dedup,
freeze-authority blocker, guardrail cap).

## Project structure

```
index.ts            Entrypoint: pipeline + CLI (--from-snapshot, --help)
src/
  config.ts         Env config + tiny .env loader (no dependency)
  coingecko.ts      CoinGecko client (new pools, SOL price, trending)
  scoring.ts        Deterministic 0–100 scoring v2 (pure functions)
  solana.ts         Read-only Solana RPC (wallet + mint safety)
  jupiter.ts        Read-only Jupiter swap quotes
  decision.ts       Agent decision engine (verdict + reasons + guardrail)
  report.ts         Markdown + JSON report builders
  types.ts          Shared types
test/
  scoring.test.ts   Scoring + decision tests (npm test)
examples/
  sample-report.md  Real report from a live run
  sample-report.json  Structured output of the same run
```

## Example output

See [`examples/sample-report.md`](examples/sample-report.md) — a real report
captured from a live run against the CoinGecko API (no key), public Solana
RPC, and Jupiter.

## Limitations (honest notes)

- Without a CoinGecko API key, `trending_pools` returns HTTP 401 and the
  keyless `new_pools` allowance is intermittent — the client retries with
  backoff and continues with fewer pages rather than dying, but a free Demo
  key makes runs reliable and unlocks the trending cross-check.
- Many brand-new pools report `FDV: null` and unverified metadata; the scout
  flags this instead of guessing.
- Jupiter may have no route yet for a token launched minutes ago; the quote
  then reports "no route" instead of a number.
- The configured wallet may hold 0 SOL and no SPL tokens — the report shows
  that honestly rather than hiding it.

## License

MIT — Copyright (c) 2026 Haikal Raffa. See [LICENSE](LICENSE).

*Data: CoinGecko API — https://www.coingecko.com/en/api*
