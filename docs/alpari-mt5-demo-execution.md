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
- Orders require a broker-confirmed `TRADE_RETCODE_DONE` plus an order or deal ticket before an `executed` acknowledgement is sent.
- It does not contain a live-account execution mode or any position-close command implementation.

## Fixed safety boundary
- Approved identity: owner `a53c24d3-1759-4de6-816d-8eef6e04b141`, MT5 login `53352047`, server `Alpari-MT5-Demo`.
- Bridge token stays only in the local EA input and Supabase secret storage; never commit or send it in chat.
- The EA source has **not** been compiled in MetaEditor or tested against a broker demo session.
- The EA is not installed on the user's terminal. No broker order has been sent.

## Work still required before any demo order
- Compile the EA in MetaEditor and fix every compiler error/warning.
- Add a dedicated server-side strategy scanner that emits only verified broker symbol names, applies account-equity risk sizing and risk caps, and calls this queue. Existing paper scanner must remain untouched.
- Add a site panel for OFF/ON state, terminal heartbeat, order status, broker tickets, and emergency stop.
- Harden replay recovery and terminal acknowledgement retry; a command claimed immediately before a terminal crash can remain claimed until manual reconciliation.
- Add server-side automation OFF by default, daily loss and open-risk controls, symbol allowlist, spread/slippage limits, and terminal heartbeat timeout.
- Review the function's JWT configuration and deploy it only with `verify_jwt=false` plus its own owner-JWT/terminal-token validation.
- Apply migrations and deploy the new function only after explicit final approval and security review.
- Test expiry, duplicate polling, restart/replay, market-closed response, invalid SL/TP, insufficient margin, disconnect, emergency stop, and broker-confirmed order/deal tickets during an open demo market session.

## User-side setup later
- Windows PC must stay awake and online, with MT5 logged into the approved demo account.
- Add `https://jpapaabbgfbocivqaryl.supabase.co` to MT5's allowed WebRequest URLs.
- Install and compile `mt5/ForexIntelligenceDemoExecutor.mq5` in MetaEditor.
- Copy the existing bridge token into this EA's local `InpBridgeToken` input without sharing it in chat.
- Keep `InpEnableDemoExecution=false` until compilation, server deployment, scanner integration, and the demo safety checks have passed. Only then deliberately enable it on the verified demo account.

## Current gate
The EA source and queue foundation are staged on a feature branch only. It is not compiled, installed, deployed, or active. The site scanner is not yet connected to this queue, so no automatic strategy signal can currently reach MT5.
