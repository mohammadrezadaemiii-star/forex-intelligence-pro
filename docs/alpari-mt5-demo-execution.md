# Alpari MT5 demo execution foundation

## Current verified state
- Production bridge `mt5-readonly-bridge` is read-only and must remain unchanged.
- Its accepted identity is fixed to login `53352047` on `Alpari-MT5-Demo`.
- The repository currently has no tracked MT5 Expert Advisor source and no command-polling endpoint.
- This feature branch is isolated from `main`; no production function or database was changed.

## Design
1. Keep the existing paper scanner and read-only account snapshot flow intact.
2. Add a separate command queue (`mt5_order_commands`) that is accessible only to trusted Edge Functions using the service role. Browser clients must never receive direct table permissions.
3. An owner-authenticated Edge Function creates commands only for the fixed demo login/server. Commands have a short expiry, unique idempotency key, required SL/TP for market orders, and a hard initial volume ceiling of 0.10 lots.
4. A separate MT5 EA polls with the bridge token, verifies the account login/server and terminal connectivity locally, and executes only commands explicitly approved for the demo account. It must acknowledge broker retcodes and tickets; duplicate command IDs must never be sent twice.
5. Acknowledgements update command status and are correlated to the account snapshot/positions.
6. The UI gets its own Alpari execution panel and independent enable switch. The switch defaults OFF. The live-account path is not implemented and remains blocked.

## Fail-closed requirements before any execution is enabled
- Reject commands if account identity differs, terminal heartbeat is stale, market is closed, symbol/volume constraints fail, quotes are stale, margin is insufficient, SL/TP are invalid, or risk limits are exceeded.
- Enforce one active command per idempotency key and use a durable EA-side processed-command ledger.
- Add a daily loss lockout, max open positions, max spread, max slippage, and a global stop switch.
- Never treat an HTTP 200 snapshot response as evidence that an order was placed.
- EA must return exact MQL5 trade retcode, order/deal ticket, and terminal error details.
- Close/modify operations must be scoped to positions on the approved demo account only.

## Test gate
No automatic order dispatch until:
- migration and Edge Functions are reviewed and deployed separately;
- EA source is compiled in MetaEditor with zero errors/warnings;
- demo account identity is confirmed by the EA itself;
- manual test order is accepted during an open market session;
- duplicate polling, expired commands, disconnects, market-closed response, SL/TP rejection, and emergency stop are tested;
- site displays the broker-confirmed order/deal ticket and position state.

## Computer at home
The Windows PC must stay awake, connected to the internet, and have MT5 running and logged into the demo account. If terminal/heartbeat becomes stale, the system must stop creating or dispatching orders. A PC reboot or MT5 restart must not silently re-enable automation.

## Explicitly not done in this branch yet
- No command Edge Function deployed.
- No EA order execution code deployed.
- No migration applied to Supabase.
- No UI switch or automatic execution enabled.
- No trade sent.
