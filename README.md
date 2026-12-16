# Forex Intelligence Pro

Persian-first market research terminal for Forex, precious metals and crypto.

## Implemented
- Searchable market catalogue and browser-local watchlist.
- TradingView hosted chart widgets for chart viewing.
- Rule-based technical analysis from OHLC candles: EMA 20/50/200, RSI 14, MACD, ATR 14, Bollinger Bands, support/resistance and a transparent confluence score.
- Persian algorithmic report with bullish/bearish scenarios and explicit invalidation conditions. No generative AI API key is required.
- Timeframe selector (5m, 15m, 1h, 4h, 1d, 1w).
- Live quote stream over WebSocket and historical OHLCV through a server-side SiftingIO proxy.
- Position-risk calculator and browser-local paper trade journal.

## Market data architecture
- SiftingIO REST provides historical bars; its WebSocket provides live ticks. Official docs: https://sifting.io/docs/quickstart and https://sifting.io/docs/websocket
- Supported analysis markets: major Forex pairs, XAUUSD, XAGUSD and supported crypto symbols. Index charts remain available through TradingView, but historical index analysis is not enabled by this provider adapter.
- Provider prices are aggregated reference data and may differ from a broker's bid/ask, spread and execution price. “Sub-100ms median API delivery” is the provider's published delivery claim, not a guarantee of zero end-to-end delay.
- Free tier has usage limits and market-specific terms. Commodity free access is limited to evaluation/internal non-commercial use; customer-facing commercial display requires the appropriate license/plan. Review https://sifting.io/free-market-data-api and https://sifting.io/product/commodities before publishing the feed to customers.
- Never put the SiftingIO API key in browser code, Vite variables, or this repository.

## Deploy the market-data Worker
1. Create a Cloudflare Worker from `worker/index.js` (Wrangler config is in `worker/wrangler.toml`).
2. Add the provider credential as a Worker secret named `SIFTING_API_KEY`; never commit it.
3. Deploy the Worker and copy its HTTPS URL.
4. In GitHub repository Settings → Secrets and variables → Actions, create repository secret `MARKET_DATA_API_BASE` with that Worker URL (for example `https://your-worker.workers.dev`).
5. Push/re-run the Pages workflow. The site uses the Worker for REST history and the authenticated live WebSocket stream.

The Worker exposes `/health`, `/history`, `/quote`, and `/ws`. The provider key stays server-side.

## Local setup
Requires Node.js 20+:

    npm install
    npm run dev

For local development, set `VITE_MARKET_DATA_API_BASE` to your deployed Worker URL in an untracked `.env.local` file.

## Supabase
Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY for client authentication. Never expose a service-role key.

## Deploy
GitHub Actions builds the Vite app and deploys to GitHub Pages. Configure Pages source as GitHub Actions.
