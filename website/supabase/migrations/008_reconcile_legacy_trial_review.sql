-- Apply after 007. No bulk order updates. Reconciliation occurs only after server-side PayPal verification.
create or replace function public.record_capture(p_order uuid,p_capture text,p_payer text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare o orders; begin
 select * into o from orders where id=p_order for update;
 if not found or o.closed_at is not null or o.status in ('refunded','reversed') then raise exception 'REVOKED'; end if;
 -- Only the legacy trial gate left exactly this unfulfilled, captured review shape.
 if o.status='review' and (o.plan<>'trial' or o.paid_at is not null or o.payer_ref is not null or o.provider_capture_id is distinct from p_capture or o.provider_capture_id is null or exists(select 1 from licenses where order_id=o.id)) then raise exception 'REVOKED'; end if;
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
