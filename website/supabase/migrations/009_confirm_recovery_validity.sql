-- Never advertise a recovery link as valid beyond the original plan's expiry.
create or replace function public.issue_recovery(p_session uuid,p_order uuid,p_ticket text,p_note text) returns timestamptz
language plpgsql security definer set search_path=public,pg_temp as $$
declare s recovery_sessions; o orders; l licenses; until_at timestamptz; begin
 select * into s from recovery_sessions where id=p_session for update;
 if not found or s.expires_at<=now() then raise exception 'EXPIRED'; end if;
 select * into o from orders where id=p_order for update;
 if not found or o.status<>'paid' then raise exception 'NOT_PAID'; end if;
 select * into l from licenses where order_id=o.id for update;
 if not found or l.revoked_at is not null then raise exception 'REVOKED'; end if;
 if l.expires_at is not null and l.expires_at<=now() then raise exception 'EXPIRED'; end if;
 if exists(select 1 from recovery_tokens where session_id=s.id and consumed_at is not null) then raise exception 'RECOVERY_USED'; end if;
 update recovery_tokens set superseded_at=now() where session_id=s.id and consumed_at is null and superseded_at is null;
 until_at:=least(now()+interval '24 hours',s.expires_at,coalesce(l.expires_at,'infinity'::timestamptz));
 insert into recovery_tokens(session_id,license_id,ticket_hash,expires_at,operator_note) values(s.id,l.id,p_ticket,until_at,p_note);
 return until_at;
end $$;

-- A confirmed link must still be redeemable for the original paid license.
create or replace function public.confirm_recovery(p_ticket text) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare t recovery_tokens; s recovery_sessions; l licenses; o orders; begin
 select * into t from recovery_tokens where ticket_hash=p_ticket for update;
 if not found then raise exception 'UNAUTHORIZED'; end if;
 if t.superseded_at is not null then raise exception 'EXPIRED'; end if;
 if t.consumed_at is not null then raise exception 'RECOVERY_USED'; end if;
 select * into s from recovery_sessions where id=t.session_id;
 if s.expires_at<=now() then raise exception 'EXPIRED'; end if;
 select * into l from licenses where id=t.license_id for update;
 select * into o from orders where id=l.order_id;
 if l.revoked_at is not null or o.status<>'paid' then raise exception 'REVOKED'; end if;
 if l.expires_at is not null and l.expires_at<=now() then raise exception 'PLAN_EXPIRED'; end if;
 if t.expires_at<=now() then raise exception 'EXPIRED'; end if;
 update recovery_tokens set confirmed_at=coalesce(confirmed_at,now()) where id=t.id;
 return true;
end $$;
