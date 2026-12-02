-- Apply after 011. Replayed refund and reversal notifications must not downgrade a terminal state.
create or replace function public.revoke_order(p_provider_order text,p_state text) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare o orders; effective_state text; begin
 if p_state not in ('refunded','reversed','review') then raise exception 'REVOKED'; end if;
 select * into o from orders where provider_order_id=p_provider_order for update;
 if not found then return false; end if;
 effective_state:=case
  when o.status='reversed' or p_state='reversed' then 'reversed'
  when o.status='refunded' or p_state='refunded' then 'refunded'
  else 'review' end;
 update orders set status=effective_state where id=o.id;
 update licenses set revoked_at=coalesce(revoked_at,now()) where order_id=o.id;
 update activations set revoked_at=coalesce(revoked_at,now())
  where license_id in(select id from licenses where order_id=o.id);
 return true;
end $$;
revoke all on function public.revoke_order(text,text) from public,anon,authenticated;
grant execute on function public.revoke_order(text,text) to service_role;
