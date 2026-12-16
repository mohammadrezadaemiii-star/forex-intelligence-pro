# Forex Intelligence Pro

Persian-first market research terminal for Forex, precious metals and crypto.

## Implemented
- Searchable market catalogue and browser-local watchlist.
- TradingView hosted chart widgets for chart viewing.
- Rule-based technical analysis from OHLC candles for supported Forex pairs, gold/silver, major equity indices and Binance spot crypto pairs: EMA 20/50/200, RSI 14, MACD, ATR 14, Bollinger Bands, recent support/resistance and a transparent confluence score.
- Persian algorithmic report with bullish/bearish scenarios, ATR-based illustrative levels and explicit invalidation conditions. No generative AI API key is required.
- Timeframe selector (5m, 15m, 1h, 4h, 1d, 1w).
- Position-risk calculator and browser-local paper trade journal.
- Supabase email authentication scaffold.

## Data coverage and limitations
- Crypto OHLC analysis uses Binance public market-data endpoints. Binance documents unauthenticated public market-data-only endpoints including klines: https://github.com/binance/binance-spot-api-docs/blob/master/faqs/market_data_only.md
- Supported Forex pairs, XAUUSD/XAGUSD and major indices use Yahoo Finance's public chart endpoint for OHLC candles. This is an unofficial public endpoint, may be rate-limited or unavailable in some regions, and is not a guaranteed production data feed. TradingView embeds are for chart display only and are not used as input to the custom indicator engine.
- The current analysis engine is deterministic technical analysis, not an LLM/AI forecast. Its score is indicator confluence, not a probability of profit or a guaranteed signal.
- A production AI assistant requires a server-side inference endpoint and secret management. Never put private AI or market-data keys in Vite VITE_ variables or browser code.
- Provider timestamps, trading sessions, spread, symbol mapping, exchange/broker differences and data entitlements must be validated before relying on any result.
- Paper trading is local browser storage only. No broker connection or real order execution exists.

## Setup
Requires Node.js 20+:

    npm install
    npm run dev

## Supabase
Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY for client authentication. Review supabase/schema.sql and back up any existing database before applying it. Never expose a service-role key.

## Deploy
GitHub Actions builds the Vite app and deploys to GitHub Pages. Configure Pages source as GitHub Actions.
