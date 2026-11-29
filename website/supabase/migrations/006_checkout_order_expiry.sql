-- Apply before deploying checkout code that allows cancelling and replacing orders.
alter table public.orders
 add column checkout_expires_at timestamptz,
 add column closed_at timestamptz,
 add column close_reason text check (close_reason in ('cancelled','expired')),
 add column capture_started_at timestamptz;
update public.orders set checkout_expires_at=created_at+interval '10 minutes';
alter table public.orders
 alter column checkout_expires_at set not null,
 alter column checkout_expires_at set default now()+interval '10 minutes',
 drop constraint orders_purchase_id_key,
 add constraint checkout_close_reason check ((closed_at is null)=(close_reason is null));
create unique index orders_one_current_per_purchase on public.orders(purchase_id) where closed_at is null;

create or replace function public.reserve_order(p_purchase uuid,p_website text,p_plan text,p_amount integer) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare s purchase_sessions; o orders; begin
 select * into s from purchase_sessions where id=p_purchase and website_hash=p_website for update;
 if not found or s.ticket_used_at is null or s.ticket_used_at<now()-interval '24 hours' or s.expires_at<=now() then raise exception 'UNAUTHORIZED'; end if;
 select * into o from orders where purchase_id=s.id and closed_at is null for update;
 if found then
  if o.plan<>p_plan and o.status='created' then raise exception 'ORDER_PLAN_LOCKED'; end if;
  return to_jsonb(o);
 end if;
 insert into orders(purchase_id,plan,amount_minor) values(s.id,p_plan,p_amount) returning * into o;
 return to_jsonb(o);
end $$;

create function public.reserve_checkout_order(p_purchase uuid,p_website text,p_plan text,p_amount integer,p_email text,p_expected uuid) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare s purchase_sessions; current_id uuid; begin
 select * into s from purchase_sessions where id=p_purchase and website_hash=p_website for update;
 if not found then raise exception 'UNAUTHORIZED'; end if;
 if p_expected is not null then
  select id into current_id from orders where purchase_id=s.id and closed_at is null for update;
  if current_id is distinct from p_expected then raise exception 'ORDER_CHANGED'; end if;
 end if;
 return public.reserve_order(p_purchase,p_website,p_plan,p_amount,p_email);
end $$;
revoke all on function public.reserve_checkout_order(uuid,text,text,integer,text,uuid) from public,anon,authenticated;
grant execute on function public.reserve_checkout_order(uuid,text,text,integer,text,uuid) to service_role;

create or replace function public.resume_checkout(p_purchase uuid,p_poll text,p_ticket text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare s purchase_sessions; o orders; begin
 select * into s from purchase_sessions where id=p_purchase and poll_hash=p_poll for update;
 if not found then raise exception 'UNAUTHORIZED'; end if;
 if s.expires_at<=now() then raise exception 'EXPIRED'; end if;
 select * into o from orders where purchase_id=s.id and closed_at is null;
 if found and o.status='paid' then return jsonb_build_object('status','paid'); end if;
 if found and o.status in ('refunded','reversed','review') then raise exception 'REVOKED'; end if;
 update purchase_sessions set ticket_hash=p_ticket,ticket_created_at=now(),ticket_used_at=null where id=s.id;
 return jsonb_build_object('status',coalesce(o.status,'not_created'));
end $$;

create or replace function public.activate_purchase(p_purchase uuid,p_poll text,p_installation uuid,p_refresh text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare s purchase_sessions; o orders; l licenses; a activations; begin
 select * into s from purchase_sessions where id=p_purchase and poll_hash=p_poll for update;
 if not found or s.installation_id<>p_installation then raise exception 'UNAUTHORIZED'; end if;
 if s.expires_at<now() then raise exception 'EXPIRED'; end if;
 select * into o from orders where purchase_id=s.id and closed_at is null;
 if not found or o.status<>'paid' then raise exception 'NOT_PAID'; end if;
 select * into l from licenses where order_id=o.id for update;
 if not found or l.revoked_at is not null then raise exception 'REVOKED'; end if;
 if l.first_activated_at is null then
  update licenses set first_activated_at=now(),expires_at=case o.plan when 'trial' then now()+interval '72 hours' when 'month' then now()+interval '30 days' else null end
  where id=l.id returning * into l;
  update purchase_sessions set expires_at=now()+interval '7 days' where id=s.id;
 end if;
 if l.expires_at is not null and l.expires_at<=now() then raise exception 'EXPIRED'; end if;
 select * into a from activations where license_id=l.id and installation_id=p_installation;
 if found then
  if a.revoked_at is not null or a.refresh_hash<>p_refresh then raise exception 'REVOKED'; end if;
 else
  if exists(select 1 from activations where license_id=l.id and revoked_at is null) then raise exception 'DEVICE_LIMIT'; end if;
  insert into activations(license_id,installation_id,refresh_hash) values(l.id,p_installation,p_refresh) returning * into a;
 end if;
 return jsonb_build_object('activation_id',a.id,'license_id',l.id,'expires_at',l.expires_at,'plan',o.plan);
end $$;

-- Both operations take the same row lock. Once a capture has been claimed, a
-- cancellation cannot release the purchase until PayPal confirms terminal nonpayment.
create function public.claim_checkout_capture(p_order uuid,p_provider text) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update orders set capture_started_at=coalesce(capture_started_at,now())
 where id=p_order and provider_order_id=p_provider and status='created' and closed_at is null;
 return found;
end $$;

create function public.close_checkout_order(p_order uuid,p_provider text,p_reason text,p_provider_unpaid boolean) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if p_reason is null or p_reason not in ('cancelled','expired') then return false; end if;
 update orders set closed_at=now(),close_reason=p_reason
 where id=p_order and provider_order_id is not distinct from p_provider
 and status='created' and closed_at is null
 and (capture_started_at is null or (p_provider is not null and p_provider_unpaid))
 and (p_reason='cancelled' or checkout_expires_at<=now());
 return found;
end $$;

revoke all on function public.claim_checkout_capture(uuid,text),public.close_checkout_order(uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.claim_checkout_capture(uuid,text),public.close_checkout_order(uuid,text,text,boolean) to service_role;

-- The four-argument capture RPC calls this overload in the same transaction.
create or replace function public.record_capture(p_order uuid,p_capture text,p_payer text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare o orders; begin
 select * into o from orders where id=p_order for update;
 if not found or o.closed_at is not null or o.status in ('refunded','reversed','review') then raise exception 'REVOKED'; end if;
 if o.status='paid' then
  if o.provider_capture_id<>p_capture then raise exception 'REVOKED'; end if;
  return jsonb_build_object('status','paid');
 end if;
 if o.plan='trial' then
  if p_payer is null then update orders set status='review',provider_capture_id=p_capture where id=o.id; return jsonb_build_object('status','review'); end if;
  insert into trial_payers values(p_payer,o.id) on conflict(payer_ref) do nothing;
  if not exists(select 1 from trial_payers where payer_ref=p_payer and order_id=o.id) then
   update orders set status='review',provider_capture_id=p_capture where id=o.id;
   return jsonb_build_object('status','review');
  end if;
 end if;
 update orders set status='paid',paid_at=now(),provider_capture_id=p_capture,payer_ref=p_payer where id=o.id;
 insert into licenses(order_id) values(o.id) on conflict(order_id) do nothing;
 return jsonb_build_object('status','paid');
end $$;
