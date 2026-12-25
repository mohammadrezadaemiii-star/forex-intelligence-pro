-- Make terminal acknowledgements safely retryable after a lost HTTP response.
-- Repeated identical acknowledgements are accepted; conflicting acknowledgements are not.
create or replace function public.ack_mt5_demo_command(
  p_id uuid, p_status text, p_order_ticket text default null,
  p_deal_ticket text default null, p_result jsonb default '{}'::jsonb,
  p_error_code text default null, p_error_message text default null
)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  changed integer;
  existing public.mt5_order_commands%rowtype;
  v_order text := nullif(left(coalesce(p_order_ticket, ''), 40), '');
  v_deal text := nullif(left(coalesce(p_deal_ticket, ''), 40), '');
  v_error_code text := nullif(left(coalesce(p_error_code, ''), 80), '');
  v_error_message text := nullif(left(coalesce(p_error_message, ''), 240), '');
  v_result jsonb := coalesce(p_result, '{}'::jsonb);
begin
  if p_status not in ('executed', 'rejected') then
    raise exception 'Invalid acknowledgement status';
  end if;

  update public.mt5_order_commands
     set status = p_status,
         executed_at = coalesce(executed_at, now()),
         broker_order_ticket = v_order,
         broker_deal_ticket = v_deal,
         result = v_result,
         error_code = v_error_code,
         error_message = v_error_message
   where id = p_id and status = 'claimed'
     and user_id = 'a53c24d3-1759-4de6-816d-8eef6e04b141'::uuid
     and account_login = '53352047' and server = 'Alpari-MT5-Demo';
  get diagnostics changed = row_count;
  if changed = 1 then return true; end if;

  -- HTTP response may have been lost after the first commit. Accept only an exact replay.
  select * into existing
    from public.mt5_order_commands
   where id = p_id
     and user_id = 'a53c24d3-1759-4de6-816d-8eef6e04b141'::uuid
     and account_login = '53352047' and server = 'Alpari-MT5-Demo';

  return found
     and existing.status = p_status
     and existing.broker_order_ticket is not distinct from v_order
     and existing.broker_deal_ticket is not distinct from v_deal
     and existing.result = v_result
     and existing.error_code is not distinct from v_error_code
     and existing.error_message is not distinct from v_error_message;
end;
$$;

revoke all on function public.ack_mt5_demo_command(uuid, text, text, text, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.ack_mt5_demo_command(uuid, text, text, text, jsonb, text, text) to service_role;
