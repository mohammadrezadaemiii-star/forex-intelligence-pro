# Alpari MT5 demo execution — staged foundation

## Verified production state
- The production `mt5-readonly-bridge` remains read-only (version 3) and has not been modified.
- The production `paper-scanner` remains the existing paper-trading scanner and has not been modified.
- The new work is isolated on `feature/alpari-demo-execution-foundation`; it is not deployed to the site or Supabase.
- Supabase currently lists only `paper-scanner` and `mt5-readonly-bridge` as active functions. No demo execution function is deployed.
- The repository's existing scanner writes simulated records to `paper_trades`; it does not send broker orders.

## Staged components on the feature branch
1. `supabase/migrations/20261225000100_mt5_demo_command_queue.sql` — private queue table with RLS, fixed owner/login/server, 45-second expiry, idempotency key, required SL/TP, and a hard 0.10 lot ceiling.
2. `supabase/migrations/20261225000200_mt5_demo_command_rpcs.sql` — atomic command claiming with row locks and server acknowledgement restricted to claimed commands.
3. `supabase/functions/mt5-demo-execution/index.ts` — separate endpoint design: owner-authenticated command creation, bridge-token terminal polling, and broker-result acknowledgement. It has not been deployed.
4. `docs/alpari-mt5-demo-execution.md` — this architecture and test record.

## Fixed safety boundary
- Approved identity is owner `a53c24d3-1759-4de6-816d-8eef6e04b141`, MT5 login `53352047`, server `Alpari-MT5-Demo`.
- No live-account execution path is part of this design.
- No production migration, endpoint deployment, EA installation, or broker order has occurred.
- The bridge token and Supabase service/secret keys must remain private and must never be placed in GitHub source or browser code.

## Work still required
- Implement and review the MT5 terminal EA, including persistent duplicate protection, broker symbol discovery/mapping, account-mode checks, quote freshness, spread/volume/margin validation, stop-loss/take-profit checks, daily loss lockout, and emergency stop.
- Compile the EA in MetaEditor and resolve all compiler warnings/errors.
- Build a new site panel and a separate server-side demo scanner. The existing paper scanner must remain untouched. The scanner must use confirmed broker symbol names and must never infer an MT5 symbol from a TradingView ticker without a verified mapping.
- Add server-side controls for automation OFF by default, max open positions, max daily loss, spread and slippage limits, and a terminal heartbeat timeout.
- Apply migrations and deploy the new function only after review. The new function must use `verify_jwt=false` because it accepts two independently authenticated caller types (owner JWT in code and terminal bridge token); it must validate both itself.
- Test command expiry, duplicate polling, restart/replay, market-closed response, invalid SL/TP, insufficient margin, disconnect, emergency stop, and actual broker-confirmed order/deal tickets during an open demo market session.

## User-side step will be needed later
The Windows PC must remain awake and online with MT5 running and logged into the approved demo account. MT5 WebRequest must allow the Supabase function URL. The EA source will need to be installed and compiled in MetaEditor. Do not enable automation until these tests pass.

## Current gate
The feature branch contains the database queue and endpoint source only. There is no executable EA and no order dispatch is active. This is deliberate: no live or demo order should be sent before the missing terminal and scanner layers are complete and verified.
