# Forex Intelligence Pro

Bilingual Persian/English market dashboard for Forex, Gold and Cryptocurrency.

## Market charts

The homepage embeds TradingView's hosted Advanced Chart and Mini Chart widgets for selected symbols. Widget availability and real-time status depend on the underlying market/data entitlement. TradingView notes that upgrading a TradingView account does not itself make website widget data real-time; real-time website data may require arrangements with the exchange. See [TradingView widgets](https://www.tradingview.com/widget/) and [Advanced Chart docs](https://www.tradingview.com/widget-docs/widgets/charts/advanced-chart/).

## Current status

- TradingView charts: embedded external widgets.
- AI analysis: UI placeholder; no inference provider connected.
- Paper trading: local in-memory demo only; no real orders.
- Supabase auth: optional and requires environment variables.
- Broker connection: not implemented; real trading disabled.

## Run locally

Requires Node.js 20+.

```bash
npm install
npm run dev
```

## Supabase setup

1. Create a Supabase project.
2. Copy `.env.example` to `.env`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Review `supabase/schema.sql`, back up any existing database, and run only after confirming it is appropriate for that project.

Never expose a Supabase service-role/secret key or private AI-provider key in browser code. Use server-side functions for secrets.

## Important data notes

TradingView widgets are hosted by TradingView and cannot be used as a raw OHLC API for custom calculations. For deterministic analysis, backtesting, alerts, or guaranteed real-time quotes, connect a licensed market-data provider directly and feed your own charting layer.

## Risk notice

For education and simulation only. This software does not provide investment advice, guarantee performance, or execute real trades.