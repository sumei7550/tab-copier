-- Website checkout sessions use the existing order and payment pipeline.
-- Existing sessions remain extension-owned. Apply only in the isolated sandbox.
alter table public.purchase_sessions
 add column source text not null default 'extension'
 check (source in ('extension','website'));

-- A website-created session has a server-only placeholder installation ID.
-- It can be claimed only through the confirmed-email recovery transaction.
create or replace function public.activate_purchase(p_purchase uuid,p_poll text,p_installation uuid,p_refresh text) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare s purchase_sessions; o orders; l licenses; a activations; begin
 select * into s from purchase_sessions where id=p_purchase and poll_hash=p_poll for update;
 if not found or s.source<>'extension' or s.installation_id<>p_installation then raise exception 'UNAUTHORIZED'; end if;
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
