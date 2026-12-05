-- Run only on a fresh, separate production Supabase project after 001-013.
-- Never apply this to the existing sandbox project.
do $$ begin
 if exists(select 1 from public.orders) then raise exception 'LIVE_SCHEMA_MUST_BE_EMPTY'; end if;
end $$;

alter table public.orders drop constraint orders_environment_check;
alter table public.orders add constraint orders_environment_check check(environment='live');
alter table public.orders alter column environment set default 'live';

create or replace function public.record_transaction_alias(p_transaction text,p_order uuid,p_source text,p_note text) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare o orders; existing uuid; begin
 select * into o from orders where id=p_order for update;
 if not found or o.environment<>'live' or o.status<>'paid' then raise exception 'NOT_PAID'; end if;
 if p_transaction=o.provider_capture_id then return true; end if;
 if exists(select 1 from orders where provider_capture_id=p_transaction and id<>p_order) then raise exception 'TRANSACTION_ALIAS_CONFLICT'; end if;
 insert into paypal_transaction_aliases(transaction_id,order_id,source,operator_note) values(p_transaction,p_order,p_source,p_note)
 on conflict(transaction_id) do nothing;
 select order_id into existing from paypal_transaction_aliases where transaction_id=p_transaction;
 if existing<>p_order then raise exception 'TRANSACTION_ALIAS_CONFLICT'; end if;
 return true;
end $$;
