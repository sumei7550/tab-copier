-- Read-only check after applying 001-014 to the separate production project.
select
  current_database() as database_name,
  (select count(*) from public.orders) as order_count,
  (select column_default
   from information_schema.columns
   where table_schema = 'public' and table_name = 'orders' and column_name = 'environment') as order_environment_default,
  (select pg_get_constraintdef(c.oid)
   from pg_constraint c
   where c.conrelid = 'public.orders'::regclass
     and c.conname = 'orders_environment_check') as order_environment_constraint,
  to_regprocedure('public.record_transaction_alias(text,uuid,text,text)') is not null as has_transaction_alias_function,
  to_regprocedure('public.activate_purchase(uuid,text,uuid,text)') is not null as has_activate_purchase_function,
  exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'purchase_sessions' and column_name = 'source'
  ) as has_purchase_source_column;
