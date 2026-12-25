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
4. `supabase/config.toml` — disables gateway JWT verification only for the two staged functions because each validates its own owner JWT/terminal token or dedicated CRON secret internally.
5. `mt5/ForexIntelligenceDemoExecutor.mq5` — terminal EA, disabled by default and hard-restricted to the specified Alpari USD demo account.
6. `supabase/functions/mt5-demo-scanner/` — separate scanner that reads a fresh approved demo snapshot, scans only USD-quoted major FX pairs, requires an explicit broker symbol map, sizes from account equity, and queues at most one expiring command. The production paper scanner is untouched.
7. `supabase/migrations/20261225000300_mt5_demo_ack_retry.sql` — makes identical acknowledgement retries safe after a lost HTTP response.
8. `supabase/migrations/20261225000400_mt5_demo_risk_budget.sql` — adds a per-order USD risk budget for broker-side loss verification.
9. `supabase/migrations/20261225000500_mt5_demo_terminal_heartbeat.sql` — private EA heartbeat and daily closed-PnL state.
10. `src/components/MT5DemoStatus.jsx` plus the owner-only navigation entry — read-only terminal health, risk gate and recent broker-command journal.
11. `.github/workflows/validate-mt5-demo.yml` — frontend production build plus Deno type-check workflow.
12. This document records the remaining gates.

## EA protections currently implemented in source
- Automation OFF by default; no command polling while OFF.
- Exact demo login, server, and USD account-currency checks.
- Maximum 0.10 lot, default one EA-managed open position, spread ceiling, quote-age check, broker volume-step/min/max validation, margin reserve, broker stop-distance and SL/TP direction checks.
- Daily closed-PnL lockout for this EA magic number.
- Unique command comment and local terminal Global Variable guard.
- The EA sends an authenticated heartbeat every 15 seconds, explicitly attesting demo account mode and including broker connection, local execution switch, actual terminal/account trading permissions, magic-number daily closed PnL and EA-managed open-position count, even while order automation is OFF. The scanner requires a fresh heartbeat, local execution ON, trading permissions ON, and applies a server-side daily-loss gate of the lower of USD 25 or 2% of equity.
- Broker result is written to a local pending-ack journal before the HTTP acknowledgement; queue polling pauses until the server confirms it. The server RPC accepts only an identical replay, so a lost response does not strand a successfully acknowledged command.
- Before sending an order, the EA uses broker `OrderCalcProfit` at the proposed stop price and rejects the order if the expected loss exceeds the command's USD budget or 0.50% of current equity.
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
- Configure and independently verify `MT5_SYMBOL_MAP` using the exact symbol names and contract/volume specifications shown by the Alpari terminal. The scanner deliberately emits no command for an unmapped symbol.
- Configure the separate `CRON_SECRET`, `MT5_SYMBOL_MAP`, and keep `MT5_DEMO_AUTOMATION_ENABLED` absent/false until review. The scanner currently limits itself to EUR/USD, GBP/USD, AUD/USD and NZD/USD; metals, crosses, crypto and JPY-quoted pairs are excluded.
- The scanner requires a fresh read-only snapshot and terminal heartbeat (maximum 120 seconds), the local EA execution switch and terminal trading permissions ON, no open account positions, no pending/claimed command, a quality score of at least 75, multi-timeframe alignment, RR of at least 1.5, and a 0.25%/0.35%/0.50% equity risk tier. Volume is rounded down to the broker step and rejected if below broker minimum or above 0.10 lot.
- Add persistent server-side daily-loss accounting and a site emergency-stop/heartbeat panel before enabling any execution. The EA currently has a local USD 25 daily closed-PnL lockout; the server scanner does not yet have a broker-deal history feed for independent daily-loss reconciliation.
- The owner-only read-only MT5 status panel is staged. Add an authenticated emergency-stop control only after a separate review; the current panel intentionally has no order/kill-switch mutation controls.
- A command claimed immediately before a terminal crash, before the broker execution result is written to the local journal, remains claimed for manual reconciliation. It is intentionally not auto-reclaimed because the server cannot safely know whether the broker accepted the order.
- The scanner has a server-side OFF-by-default kill switch, exact symbol allowlist, fresh-terminal-snapshot requirement, one-position/one-command gate, and per-command risk budget. Add independent server-side daily-loss reconciliation from broker deal history and an emergency-stop/site status panel before enabling execution.
- Review the functions' JWT configuration and deploy them only with `verify_jwt=false` plus their own owner-JWT/terminal-token or CRON-secret validation. The execution endpoint now also rejects symbols absent from the explicit broker symbol map.
- Apply migrations and deploy the new function only after explicit final approval and security review.
- Test expiry, duplicate polling, restart/replay, market-closed response, invalid SL/TP, insufficient margin, disconnect, emergency stop, and broker-confirmed order/deal tickets during an open demo market session.

## User-side setup later
- Windows PC must stay awake and online, with MT5 logged into the approved demo account.
- Add `https://jpapaabbgfbocivqaryl.supabase.co` to MT5's allowed WebRequest URLs.
- Install and compile `mt5/ForexIntelligenceDemoExecutor.mq5` in MetaEditor.
- Copy the existing bridge token into this EA's local `InpBridgeToken` input without sharing it in chat.
- The EA can send read-only heartbeat snapshots while `InpEnableDemoExecution=false`; keep that setting OFF until compilation, server deployment, scanner integration, and demo safety checks have passed. Only then deliberately enable it on the verified demo account.

## Current gate
The isolated demo scanner source and queue integration are now present on this feature branch, but the scanner cannot enqueue anything until its explicit symbol map and server kill switch are configured. The EA is not compiled, installed, deployed, or active. No migration has been applied and no broker order has been sent. The existing production read-only bridge and paper scanner remain unchanged.
