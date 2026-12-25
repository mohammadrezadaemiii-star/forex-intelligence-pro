-- Require a per-command maximum USD loss budget and let the terminal verify it
-- using the broker's own contract specifications via OrderCalcProfit.
alter table public.mt5_order_commands
  add column if not exists max_risk_usd numeric(12,2);

alter table public.mt5_order_commands
  drop constraint if exists mt5_command_risk_budget_check;

alter table public.mt5_order_commands
  add constraint mt5_command_risk_budget_check check (
    (command_type = 'market_order' and max_risk_usd is not null and max_risk_usd > 0)
    or
    (command_type = 'close_position' and max_risk_usd is null)
  );
