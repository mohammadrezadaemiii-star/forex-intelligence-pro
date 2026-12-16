# Forex Intelligence Pro

A bilingual Persian/English demo workspace for Forex, Gold and Cryptocurrency market analysis, portfolio monitoring, risk controls and virtual paper trading.

## Current status

This is an early **demo frontend**. Market prices and chart data are illustrative placeholders, the AI assistant is not connected to an inference service, and paper trades are stored only in browser state. No broker connection or real order execution is implemented.

## Requirements

- Node.js 20+
- npm
- Optional Supabase project for authentication and database setup

## Run locally

```bash
npm install
npm run dev
```

## Supabase setup

1. Create a Supabase project.
2. Copy `.env.example` to `.env`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Review `supabase/schema.sql`, back up any existing database, and run it only in a suitable new/test project.

Never put a Supabase service-role key or private AI/provider key in frontend code. Use server-side functions for secrets.

## Planned integrations

- Licensed real-time market data provider
- Server-side AI analysis endpoint
- Persistent paper-trading ledger
- Economic calendar and news provider
- Optional broker integration, disabled by default

## Risk notice

For education and simulation only. Nothing here is investment advice or a guarantee of results. Validate all data and calculations before any live use.