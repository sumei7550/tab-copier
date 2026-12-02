-- Let a user compare different purchase addresses without a session-wide cooldown.
-- Retain per-address and daily caps for mail volume and lookup abuse.
create or replace function public.reserve_recovery_email(p_session uuid,p_secret text,p_email_hash text) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare s recovery_sessions; begin
 if p_email_hash is null or p_email_hash !~ '^[0-9a-f]{64}$' then raise exception 'UNAUTHORIZED'; end if;
 select * into s from recovery_sessions where id=p_session and secret_hash=p_secret for update;
 if not found or s.expires_at<=now() then raise exception 'UNAUTHORIZED'; end if;
 perform pg_advisory_xact_lock(101010);
 if (select count(*) from recovery_email_attempts where created_at>now()-interval '24 hours')>=80
 or (select count(*) from recovery_email_attempts where email_hash=p_email_hash and created_at>now()-interval '24 hours')>=5
 or (select count(*) from recovery_email_attempts where session_id=p_session and created_at>now()-interval '24 hours')>=12
 or exists(select 1 from recovery_email_attempts where email_hash=p_email_hash and created_at>now()-interval '30 seconds') then return false; end if;
 insert into recovery_email_attempts(session_id,email_hash) values(p_session,p_email_hash);
 return true;
end $$;
