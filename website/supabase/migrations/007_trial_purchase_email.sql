-- One 3-day pass per purchase contact email. PayPal account is not a limit key.
-- Run after 006, before deploying the corresponding checkout messages.
create table public.trial_purchase_emails (
 email text primary key,
 order_id uuid not null references public.orders(id),
 used_at timestamptz
);
alter table public.trial_purchase_emails enable row level security;
revoke all on public.trial_purchase_emails from public,anon,authenticated;
insert into public.trial_purchase_emails(email,order_id,used_at)
select distinct on (lower(purchase_email)) lower(purchase_email),id,coalesce(paid_at,created_at)
from public.orders where plan='trial' and status in ('paid','refunded','reversed') and purchase_email is not null
order by lower(purchase_email),coalesce(paid_at,created_at),id;

create function public.claim_trial_purchase_email(p_order uuid) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare o orders; reservation trial_purchase_emails; previous orders; begin
 select * into o from orders where id=p_order for update;
 if not found then raise exception 'ORDER_CHANGED'; end if;
 if o.plan<>'trial' then return true; end if;
 if o.purchase_email is null then raise exception 'INVALID_PURCHASE_EMAIL'; end if;
 insert into trial_purchase_emails(email,order_id) values(lower(o.purchase_email),o.id) on conflict(email) do nothing;
 select * into reservation from trial_purchase_emails where email=lower(o.purchase_email) for update;
 -- Paid order history is authoritative; the ledger also preserves consumed/refunded usage.
 if exists(select 1 from orders where plan='trial' and purchase_email=lower(o.purchase_email) and status='paid' and id<>o.id) then raise exception 'TRIAL_EMAIL_USED'; end if;
 if reservation.order_id=o.id then return true; end if;
 if reservation.used_at is not null then raise exception 'TRIAL_EMAIL_USED'; end if;
 select * into previous from orders where id=reservation.order_id;
 if previous.closed_at is null and (previous.status='paid' or previous.capture_started_at is not null or previous.checkout_expires_at>now()) then raise exception 'TRIAL_EMAIL_PENDING'; end if;
 update trial_purchase_emails set order_id=o.id where email=lower(o.purchase_email);
 return true;
end $$;

create or replace function public.reserve_order(p_purchase uuid,p_website text,p_plan text,p_amount integer,p_email text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare o orders; begin
 if p_email is null or length(p_email)>254 or p_email !~ '^[^[:space:]@<>]+@[^[:space:]@<>]+\.[^[:space:]@<>]+$' then raise exception 'INVALID_PURCHASE_EMAIL'; end if;
 select * into o from jsonb_populate_record(null::orders,public.reserve_order(p_purchase,p_website,p_plan,p_amount));
 if o.status<>'created' then return to_jsonb(o); end if;
 if o.purchase_email is not null and o.purchase_email<>lower(trim(p_email)) then raise exception 'PURCHASE_EMAIL_LOCKED'; end if;
 update orders set purchase_email=lower(trim(p_email)) where id=o.id returning * into o;
 perform public.claim_trial_purchase_email(o.id);
 return to_jsonb(o);
end $$;

create or replace function public.claim_checkout_capture(p_order uuid,p_provider text) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare claimed boolean; begin
 update orders set capture_started_at=coalesce(capture_started_at,now())
 where id=p_order and provider_order_id=p_provider and status='created' and closed_at is null;
 claimed:=found;
 if claimed then perform public.claim_trial_purchase_email(p_order); end if;
 return claimed;
end $$;

create or replace function public.record_capture(p_order uuid,p_capture text,p_payer text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare o orders; begin
 select * into o from orders where id=p_order for update;
 if not found or o.closed_at is not null or o.status in ('refunded','reversed','review') then raise exception 'REVOKED'; end if;
 if o.status='paid' then
  if o.provider_capture_id<>p_capture then raise exception 'REVOKED'; end if;
  return jsonb_build_object('status','paid');
 end if;
 -- Money already captured must be honored, including late external settlements.
 -- Eligibility is checked before approval/capture, never by rejecting a paid trial.
 update orders set status='paid',paid_at=now(),provider_capture_id=p_capture,payer_ref=p_payer where id=o.id;
 insert into licenses(order_id) values(o.id) on conflict(order_id) do nothing;
 if o.plan='trial' and o.purchase_email is not null then
  insert into trial_purchase_emails(email,order_id,used_at) values(lower(o.purchase_email),o.id,now())
  on conflict(email) do update set order_id=case when trial_purchase_emails.used_at is null then excluded.order_id else trial_purchase_emails.order_id end,used_at=coalesce(trial_purchase_emails.used_at,excluded.used_at);
 end if;
 return jsonb_build_object('status','paid');
end $$;
revoke all on function public.claim_trial_purchase_email(uuid) from public,anon,authenticated;
grant execute on function public.claim_trial_purchase_email(uuid) to service_role;
-- trial_payers is retained as historical data but is no longer consulted or written.
-- Existing review orders are deliberately not converted without payment investigation.
