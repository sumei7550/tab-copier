-- Apply only to the shared Sandbox project after migrations 001-013.
-- Do not run 014 here; 014 is the separate empty-production-project setup.
-- Move Tab Copier's existing business objects without copying or dropping rows.
create schema if not exists tab_copier;

do $$
declare
  table_name text;
  fn record;
begin
  foreach table_name in array array[
    'purchase_sessions', 'orders', 'licenses', 'activations',
    'payment_events', 'rate_buckets', 'trial_payers',
    'recovery_sessions', 'recovery_tokens', 'paypal_transaction_aliases',
    'trial_purchase_emails', 'recovery_email_attempts'
  ] loop
    if to_regclass(format('public.%I', table_name)) is null then
      raise exception 'TAB_COPIER_TABLE_NOT_FOUND: %', table_name;
    end if;
    execute format('alter table public.%I set schema tab_copier', table_name);
  end loop;

  for fn in
    select p.oid::regprocedure as signature
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prokind = 'f'
      and p.proname = any (array[
        'consume_rate', 'exchange_checkout', 'reserve_order', 'record_capture',
        'activate_purchase', 'refresh_activation', 'revoke_order',
        'issue_recovery', 'confirm_recovery', 'redeem_recovery',
        'resume_checkout', 'record_transaction_alias', 'reserve_checkout_order',
        'claim_checkout_capture', 'close_checkout_order',
        'claim_trial_purchase_email', 'reserve_recovery_email'
      ])
  loop
    execute format('alter function %s set schema tab_copier', fn.signature);
    execute format('alter function %s set search_path = tab_copier, pg_temp', fn.signature);
  end loop;
end
$$;

grant usage on schema tab_copier to service_role;
grant all on all tables in schema tab_copier to service_role;
grant usage, select on all sequences in schema tab_copier to service_role;
grant execute on all functions in schema tab_copier to service_role;

alter default privileges in schema tab_copier
  grant all on tables to service_role;
alter default privileges in schema tab_copier
  grant usage, select on sequences to service_role;
alter default privileges in schema tab_copier
  grant execute on functions to service_role;
