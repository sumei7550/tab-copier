-- Limit automated recovery email volume independently of the browser or IP.
create table public.recovery_email_attempts (
 id bigint generated always as identity primary key,
 session_id uuid not null references public.recovery_sessions(id),
 email_hash text not null,
 created_at timestamptz not null default now()
);
create index recovery_email_attempts_email_time on public.recovery_email_attempts(email_hash,created_at desc);
create index recovery_email_attempts_session_time on public.recovery_email_attempts(session_id,created_at desc);
alter table public.recovery_email_attempts enable row level security;
revoke all on public.recovery_email_attempts from public,anon,authenticated;

create function public.reserve_recovery_email(p_session uuid,p_secret text,p_email_hash text) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
declare s recovery_sessions; begin
 if p_email_hash is null or p_email_hash !~ '^[0-9a-f]{64}$' then raise exception 'UNAUTHORIZED'; end if;
 select * into s from recovery_sessions where id=p_session and secret_hash=p_secret for update;
 if not found or s.expires_at<=now() then raise exception 'UNAUTHORIZED'; end if;
 -- A global transaction lock prevents concurrent requests from exceeding the mail budget.
 perform pg_advisory_xact_lock(101010);
 if (select count(*) from recovery_email_attempts where created_at>now()-interval '24 hours')>=80
 or (select count(*) from recovery_email_attempts where email_hash=p_email_hash and created_at>now()-interval '24 hours')>=3
 or (select count(*) from recovery_email_attempts where session_id=p_session and created_at>now()-interval '24 hours')>=3
 or exists(select 1 from recovery_email_attempts where session_id=p_session and created_at>now()-interval '1 minute') then return false; end if;
 insert into recovery_email_attempts(session_id,email_hash) values(p_session,p_email_hash);
 return true;
end $$;
revoke all on function public.reserve_recovery_email(uuid,text,text) from public,anon,authenticated;
grant execute on function public.reserve_recovery_email(uuid,text,text) to service_role;
