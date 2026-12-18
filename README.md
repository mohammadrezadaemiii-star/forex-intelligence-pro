# Forex Intelligence Pro

Persian-first market research terminal for Forex, precious metals and crypto. The application is an analysis and paper-trading product; it does not place live broker orders and does not promise profitable or certain signals.

## Current product capabilities

- Searchable market catalogue with major FX pairs, precious metals, crypto and selected indices.
- TradingView chart widgets for chart viewing.
- Rule-based technical analysis from OHLC candles: EMA 20/50/200, RSI 14, MACD, ATR 14, Bollinger Bands, support/resistance, regression channel and a transparent confluence score.
- Multi-timeframe confirmation, data freshness checks and a fundamental event-risk gate.
- Market scanner, conditional paper plans, paper portfolio, signal outcome journal, backtesting and position-risk calculator.
- Persian-first interface with English translation, responsive layouts and installable PWA support.
- Supabase authentication and per-user cloud storage for paper trades and signal history. Local legacy journal migration is restricted to the original owner account; browser-local journal data is namespaced by authenticated user.
- Membership foundation with a default active Free plan for new and existing accounts, read-only customer access to plan and subscription data, and private payment-event storage.

## Membership and payments

The Free plan is the default for every account without an existing subscription. Pro and Elite are catalog entries only until a lawful payment provider is onboarded. No paid plan is activated by a browser redirect or client-side action.

Payment orders and payment events are designed for server-side verification. Actual IRR/IRT, USD and EUR checkout is **not live**: merchant onboarding, approved provider credentials, webhook secrets and server-side deployment are still required. Never place payment secrets or Supabase service-role keys in browser code or Git.

## Market data architecture

- Biquote SignalR is the primary live tick stream for FX, metals and selected indices. Twelve Data REST (through the Cloudflare Worker) supplies FX/metals historical candles and a quote fallback. Binance public REST/WebSocket supplies crypto quotes and candles. Provider plan limits, feed availability and latency still apply.
- Provider prices are reference data and may differ from a broker's bid/ask, spread and execution price. A provider's published delivery target is not a guarantee of zero end-to-end delay.
- Index charts may be displayed through TradingView, but historical index analysis depends on the configured market-data provider and may not be available for every symbol.
- Free-tier usage and commercial display rights depend on the provider's current terms. Before offering paid customer-facing market data, confirm the required Twelve Data plan and commercial license: https://twelvedata.com/pricing
- Never put the Twelve Data API key in browser code, Vite variables, or this repository.

## Deploy the market-data Worker

1. Create a Cloudflare Worker from `worker/index.js` (Wrangler config is in `worker/wrangler.toml`).
2. Add the Twelve Data credential as a Worker secret named `TWELVE_DATA_API_KEY` (or keep the legacy `SIFTING_API_KEY` name temporarily); never commit it. For automated updates, add the GitHub Actions repository secret `TWELVE_DATA_API_KEY`.
3. Deploy the Worker and copy its HTTPS URL.
4. In GitHub repository Settings → Secrets and variables → Actions, create repository secret `MARKET_DATA_API_BASE` with that Worker URL.
5. Push/re-run the Pages workflow.

The Worker exposes `/health`, `/history`, `/quote`, `/signals`, `/calendar`, `/news/market`, `/ai-analysis`, and `/ws`. The Twelve Data provider key stays server-side. The AI endpoint uses the Cloudflare Workers AI binding configured in `worker/wrangler.toml` (or a server-side `GEMINI_API_KEY` secret); it requires an authenticated Supabase session and applies a basic per-IP rate limit. The Worker code must be deployed to Cloudflare for these routes to become active.

## Supabase security model

- Client code uses only a publishable key; no service-role key is shipped to the browser.
- RLS policies scope customer profiles, subscriptions, orders, paper trades and signal records to the authenticated user.
- Customer-facing membership tables have least-privilege table grants in addition to RLS.
- Payment events are not accessible to browser roles.
- New accounts receive the Free plan from an Auth trigger; existing accounts are backfilled without deleting user data.

Before launch, review Supabase Auth's leaked-password protection setting and enable it in the project's Auth security settings. Review Security Advisor after schema changes.

## Local setup

Requires Node.js 20+:

    npm install
    npm run dev

For local development, set `VITE_MARKET_DATA_API_BASE` to your deployed Worker URL in an untracked `.env.local` file. Supabase project URL and publishable key are configured in `src/lib/supabase.js`; the key is public by design and must never be replaced with a secret key.

## Deploy

GitHub Actions builds the Vite app and deploys to GitHub Pages. Configure Pages source as GitHub Actions.

## Competitive positioning and roadmap

- **TradingView:** charting, indicators and alert ecosystem. Keep the hosted chart integration; build proprietary analysis, risk and journal workflows around it rather than attempting to clone its chart engine.
- **Autochartist:** pattern recognition and volatility/price-level scanning. Prioritize a transparent pattern scanner with confidence calibration and historical outcomes.
- **Trading Central:** multi-asset technical/fundamental research. Prioritize explainable scenario reports, economic-event context and source attribution.
- **FX Blue / Myfxbook:** verified performance analytics and trade statistics. Prioritize a robust journal, equity curve, drawdown, expectancy, profit factor and exportable reports. Broker verification is not implemented.
- **Differentiation:** Persian-first UX, multi-timeframe explainability, account-level paper journal, local-market payment readiness and a single workflow from scanner to risk plan to measured outcome.

These comparisons describe product direction, not feature parity or independent performance certification.
