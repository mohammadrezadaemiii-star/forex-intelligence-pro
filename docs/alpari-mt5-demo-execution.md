# Alpari MT5 demo execution — staged foundation

## Verified production state
- Production `mt5-readonly-bridge` remains read-only and has not been modified.
- Production `paper-scanner` remains paper-only and has not been modified.
- All work is isolated on `feature/alpari-demo-execution-foundation`; nothing here is deployed.
- No production migration, execution endpoint, or broker order has been activated.

## Staged components
1. `supabase/migrations/20261225000100_mt5_demo_command_queue.sql` — private queue with RLS, fixed owner/login/server, 45-second expiry, idempotency key, required SL/TP, and 0.10-lot hard ceiling.
2. `supabase/migrations/20261225000200_mt5_demo_command_rpcs.sql` — atomic command claim and restricted acknowledgement RPCs.
3. `supabase/functions/mt5-demo-execution/index.ts` — owner-authenticated command creation plus terminal-token polling and broker-result acknowledgement. Not deployed.
4. `supabase/config.toml` — disables gateway JWT verification only for this endpoint because the function validates the owner JWT or terminal bridge token internally.
5. `mt5/ForexIntelligenceDemoExecutor.mq5` — first terminal EA implementation. It is disabled by default and hard-rejects any account except the specified Alpari USD demo login/server.
6. This document records the remaining gates.

## EA protections currently implemented in source
- Automation OFF by default; no command polling while OFF.
- Exact demo login, server, and USD account-currency checks.
- Maximum 0.10 lot, default one EA-managed open position, spread ceiling, quote-age check, broker volume-step/min/max validation, margin reserve, broker stop-distance and SL/TP direction checks.
- Daily closed-PnL lockout for this EA magic number.
- Unique command comment and local terminal Global Variable guard.
- Broker result is written to a local pending-ack journal before the HTTP acknowledgement; queue polling pauses until the server confirms it. The server RPC accepts only an identical replay, so a lost response does not strand a successfully acknowledged command.
- Acknowledgement reports actual filled volume separately from requested volume.
- Orders require a broker-confirmed `TRADE_RETCODE_DONE` or `TRADE_RETCODE_DONE_PARTIAL`, a deal ticket, and positive actual filled volume before an `executed` acknowledgement is sent.
- It does not contain a live-account execution mode or any position-close command implementation.

## Fixed safety boundary
- Approved identity: owner `a53c24d3-1759-4de6-816d-8eef6e04b141`, MT5 login `53352047`, server `Alpari-MT5-Demo`.
- Bridge token stays only in the local EA input and Supabase secret storage; never commit or send it in chat.
- The EA source has **not** been compiled in MetaEditor or tested against a broker demo session.
- The EA is not installed on the user's terminal. No broker order has been sent.

## Work still required before any demo order
- Compile the EA in MetaEditor and fix every compiler error/warning.
- Configure and independently verify `MT5_SYMBOL_MAP` using the exact symbol names and contract/volume specifications shown by the user's Alpari terminal. The scanner deliberately emits no command for an unmapped symbol.
- Configure the separate `CRON_SECRET`, `MT5_SYMBOL_MAP`, and keep `MT5_DEMO_AUTOMATION_ENABLED` absent/false until review. The scanner currently limits itself to EUR/USD, GBP/USD, AUD/USD and NZD/USD; metals, crosses, crypto and JPY-quoted pairs are excluded.
- The scanner requires a fresh read-only snapshot (maximum 120 seconds), no open account positions, no pending/claimed command, a quality score of at least 75, multi-timeframe alignment, RR of at least 1.5, and a 0.25%/0.35%/0.50% equity risk tier. Volume is rounded down to the broker step and rejected if below broker minimum or above 0.10 lot.
- Add persistent server-side daily-loss accounting and a site emergency-stop/heartbeat panel before enabling any execution. The EA currently has a local USD 25 daily closed-PnL lockout; the server scanner does not yet have a broker-deal history feed for independent daily-loss reconciliation.
- Add a site panel for OFF/ON state, terminal heartbeat, order status, broker tickets, and emergency stop.
- Harden replay recovery and terminal acknowledgement retry; a command claimed immediately before a terminal crash can remain claimed until manual reconciliation.
- Add server-side automation OFF by default, daily loss and open-risk controls, symbol allowlist, spread/slippage limits, and terminal heartbeat timeout.
- Review the functions' JWT configuration and deploy them only with `verify_jwt=false` plus their own owner-JWT/terminal-token or CRON-secret validation. The execution endpoint now also rejects symbols absent from the explicit broker symbol map.
- Apply migrations and deploy the new function only after explicit final approval and security review.
- Test expiry, duplicate polling, restart/replay, market-closed response, invalid SL/TP, insufficient margin, disconnect, emergency stop, and broker-confirmed order/deal tickets during an open demo market session.

## User-side setup later
- Windows PC must stay awake and online, with MT5 logged into the approved demo account.
- Add `https://jpapaabbgfbocivqaryl.supabase.co` to MT5's allowed WebRequest URLs.
- Install and compile `mt5/ForexIntelligenceDemoExecutor.mq5` in MetaEditor.
- Copy the existing bridge token into this EA's local `InpBridgeToken` input without sharing it in chat.
- Keep `InpEnableDemoExecution=false` until compilation, server deployment, scanner integration, and the demo safety checks have passed. Only then deliberately enable it on the verified demo account.

## Current gate
The isolated demo scanner source and queue integration are now present on this feature branch, but the scanner cannot enqueue anything until its explicit symbol map and server kill switch are configured. The EA is not compiled, installed, deployed, or active. No migration has been applied and no broker order has been sent. The existing production read-only bridge and paper scanner remain unchanged.
