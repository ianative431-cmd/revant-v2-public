-- Apply in isolation. Install the pre-request hook separately (see docs/emergency.md).
begin;
set local lock_timeout = '2s';
create schema revant_security;
revoke all on schema revant_security from public, anon, authenticated, service_role;
grant usage on schema revant_security to anon, authenticated, service_role;

create table revant_security.gate (
  singleton boolean primary key default true check (singleton),
  incident uuid,
  resumed_at timestamptz
);
insert into revant_security.gate default values;
create table revant_security.events (
  id bigint generated always as identity primary key,
  incident uuid not null,
  event text not null check (event in ('stop','approval','resume')),
  actor text not null,
  occurred_at timestamptz not null default clock_timestamp()
);
revoke all on all tables in schema revant_security from public, anon, authenticated, service_role;

-- Session creation time survives token refresh. Do not edit Supabase-managed auth tables.
create function revant_security.access_state() returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  g revant_security.gate;
  claims jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
begin
  select * into strict g from revant_security.gate where singleton;
  if g.incident is not null then return 'stopped'; end if;
  if g.resumed_at is not null and claims->>'role' = 'authenticated' and not exists (
    select 1 from auth.sessions where id = (claims->>'session_id')::uuid
      and user_id = (claims->>'sub')::uuid and created_at > g.resumed_at
  ) then return 'expired'; end if;
  return 'open';
end $$;
revoke all on function revant_security.access_state() from public;
grant execute on function revant_security.access_state() to anon, authenticated, service_role;

-- Only Supabase-verified AAL2 sessions may extend a recent administrative visit.
create table revant_security.activity (
  session_id uuid primary key,
  seen_at timestamptz not null
);
revoke all on revant_security.activity from public, anon, authenticated, service_role;
create function revant_security.visit() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims',true),'')::jsonb;
  sid uuid := (claims->>'session_id')::uuid;
  t timestamptz := clock_timestamp();
begin
  if revant_security.access_state() <> 'open' or claims->>'aal' is distinct from 'aal2' or not exists (
    select 1 from auth.sessions s join public.profiles p on p.id=s.user_id
    where s.id=sid and s.user_id=(claims->>'sub')::uuid and s.aal='aal2' and p.is_suspended is false
  ) then return false; end if;
  if not exists (select 1 from revant_security.activity where session_id=sid and seen_at > t-interval '15 minutes')
     and not exists (
       select 1 from jsonb_array_elements(claims->'amr') m
       where m->>'method' in ('totp','mfa/totp','mfa/webauthn')
         and (m->>'timestamp')::bigint between extract(epoch from t)-900 and extract(epoch from t)+30
     ) then return false;
  end if;
  if not exists (select 1 from revant_security.activity where session_id=sid) then
    delete from revant_security.activity where seen_at < t-interval '1 day';
  end if;
  insert into revant_security.activity as a values (sid,t) on conflict (session_id)
    do update set seen_at=excluded.seen_at where a.seen_at < excluded.seen_at-interval '30 seconds';
  return true;
end $$;
create function public.revant_admin_visit() returns boolean
language sql security invoker set search_path = '' as $$
  select revant_security.visit()
$$;
revoke all on function revant_security.visit(), public.revant_admin_visit() from public, anon, service_role;
grant execute on function revant_security.visit(), public.revant_admin_visit() to authenticated;

-- Applies to REST, RPC and service-role traffic. The one exception is a scalar read.
create function revant_security.check_lock() returns void
language plpgsql set search_path = '' as $$
declare state text := revant_security.access_state();
begin
  if current_setting('request.path',true) = '/rpc/revant_access_state' then
    perform set_config('revant.gate_checked', state, true);
    return;
  end if;
  if state = 'expired' then raise sqlstate 'PT401' using message = 'Session expired'; end if;
  if state is distinct from 'open' then raise sqlstate 'PT503' using message = 'Maintenance'; end if;
end $$;
revoke all on function revant_security.check_lock() from public;
grant execute on function revant_security.check_lock() to anon, authenticated, service_role;

-- Switch to this complete guard after both private deployments support TOTP.
create function revant_security.guard() returns void
language plpgsql set search_path = '' as $$
begin
  perform revant_security.check_lock();
  if left(current_setting('request.path',true),11) = '/rpc/admin_' and
     nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'role' = 'authenticated' and
     nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'aal' is distinct from 'aal2' then
    raise insufficient_privilege;
  end if;
end $$;
revoke all on function revant_security.guard() from public;
grant execute on function revant_security.guard() to anon, authenticated, service_role;

-- An absent pre-request hook must never be mistaken for a healthy deployment.
create function public.revant_access_state() returns text
language sql stable security invoker set search_path = '' as $$
  select current_setting('revant.gate_checked', true)
$$;
revoke all on function public.revant_access_state() from public;
grant execute on function public.revant_access_state() to anon, authenticated, service_role;

-- Restrict existing Storage policies without granting new object access.
create policy revant_emergency_storage on storage.objects as restrictive for all
  to anon, authenticated using ((select revant_security.access_state()) = 'open')
  with check ((select revant_security.access_state()) = 'open');

-- Direct, independently authenticated SQL logins only. No HTTP restart.
create function revant_security.approve_resume(p_incident uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if session_user in ('anon','authenticated','authenticator','service_role') then
    raise insufficient_privilege;
  end if;
  perform 1 from revant_security.gate where singleton and incident = p_incident for update;
  if not found then raise exception 'Unknown incident'; end if;
  insert into revant_security.events (incident,event,actor) values (p_incident,'approval',session_user);
  if (select count(distinct actor) from revant_security.events
      where incident = p_incident and event = 'approval'
        and occurred_at > clock_timestamp() - interval '15 minutes') < 2 then
    return false;
  end if;
  update revant_security.gate set incident = null, resumed_at = clock_timestamp() where singleton;
  insert into revant_security.events (incident,event,actor) values (p_incident,'resume',session_user);
  return true;
end $$;
revoke all on function revant_security.approve_resume(uuid) from public, anon, authenticated, service_role;

-- A recovery operator must actually connect and verify the recovery permissions.
-- Track role OIDs so recreating a login with the same name cannot reuse its check.
create table revant_security.recovery_checks (
  principal oid primary key,
  verified_at timestamptz not null
);
revoke all on revant_security.recovery_checks from public, anon, authenticated, service_role;

create function revant_security.recovery_eligible(principal oid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from pg_roles r where r.oid = principal and r.rolcanlogin and not r.rolsuper
      and r.rolname not in ('postgres','authenticator','anon','authenticated','service_role')
      and r.rolname not like 'supabase%'
      and (r.rolvaliduntil is null or r.rolvaliduntil > now())
      and has_schema_privilege(r.oid, 'revant_security', 'usage')
      and has_table_privilege(r.oid, 'revant_security.gate', 'select')
      and has_function_privilege(r.oid, 'revant_security.approve_resume(uuid)', 'execute')
  )
$$;
revoke all on function revant_security.recovery_eligible(oid) from public, anon, authenticated, service_role;
create function revant_security.verify_recovery() returns void
language plpgsql security definer set search_path = '' as $$
declare principal_id oid := session_user::regrole::oid;
begin
  if not revant_security.recovery_eligible(principal_id) then raise insufficient_privilege; end if;
  insert into revant_security.recovery_checks values (principal_id,clock_timestamp())
    on conflict (principal) do update set verified_at = excluded.verified_at;
end $$;
revoke all on function revant_security.verify_recovery() from public, anon, authenticated, service_role;
create function revant_security.recovery_ready() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) >= 2 from revant_security.recovery_checks
  where verified_at >= now() - interval '90 days' and revant_security.recovery_eligible(principal)
$$;
create function public.revant_recovery_ready() returns boolean
language sql stable security invoker set search_path = '' as $$
  select revant_security.recovery_ready()
$$;
revoke all on function revant_security.recovery_ready(), public.revant_recovery_ready() from public, anon, authenticated;
grant execute on function revant_security.recovery_ready(), public.revant_recovery_ready() to service_role;

-- Keep Realtime notifications subject to the same lock as REST and Storage.
create policy revant_emergency_notifications on public.notifications as restrictive for all
  to anon, authenticated using ((select revant_security.access_state()) = 'open')
  with check ((select revant_security.access_state()) = 'open');

create function revant_security.stop(p_actor uuid, p_session uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare g revant_security.gate;
begin
  select * into strict g from revant_security.gate where singleton for update;
  if not exists (
    select 1 from public.user_roles r
    join public.profiles p on p.id = r.user_id
    join auth.sessions s on s.user_id = r.user_id
    where r.user_id = p_actor and r.role = 'super_admin' and p.is_suspended is false
      and s.id = p_session and s.aal = 'aal2'
      and (g.resumed_at is null or s.created_at > g.resumed_at)
  ) then raise insufficient_privilege; end if;
  if g.incident is not null then return g.incident; end if;
  if not revant_security.recovery_ready() then raise insufficient_privilege; end if;
  g.incident := gen_random_uuid();
  update revant_security.gate set incident = g.incident where singleton;
  insert into revant_security.events (incident,event,actor) values (g.incident,'stop',p_actor::text);
  update public.admin_access_sessions set revoked_at = clock_timestamp() where revoked_at is null;
  perform pg_notify('revant_alert','stop');
  return g.incident;
end $$;
revoke all on function revant_security.stop(uuid,uuid) from public, anon, authenticated;
grant execute on function revant_security.stop(uuid,uuid) to service_role;

create function public.revant_emergency_stop(p_actor uuid, p_session uuid) returns uuid
language sql security invoker set search_path = '' as $$
  select revant_security.stop(p_actor,p_session)
$$;
revoke all on function public.revant_emergency_stop(uuid,uuid) from public, anon, authenticated;
grant execute on function public.revant_emergency_stop(uuid,uuid) to service_role;

-- Bounded counters only. Never record request bodies, IPs, names or URLs.
create table revant_security.signals (
  bucket timestamptz not null,
  kind text not null check (kind in ('decoy','invalid','limit','mfa')),
  hits bigint not null default 1,
  primary key (bucket,kind)
);
revoke all on revant_security.signals from public, anon, authenticated, service_role;
create function revant_security.signal(p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare total bigint;
begin
  insert into revant_security.signals as s (bucket,kind)
  values(date_trunc('hour',now()),p_kind)
  on conflict (bucket,kind) do update set hits = s.hits+1 returning hits into total;
  if total = 1 then
    delete from revant_security.signals where bucket < now() - interval '30 days';
  end if;
  if total in (1,10,100,1000) then perform pg_notify('revant_alert', p_kind); end if;
end $$;
create function public.revant_security_signal(p_kind text) returns void
language sql security invoker set search_path = '' as $$
  select revant_security.signal(p_kind)
$$;
create function revant_security.summary() returns table(kind text, hits bigint)
language sql stable security definer set search_path = '' as $$
  select s.kind, sum(s.hits)::bigint from revant_security.signals s
  where s.bucket >= date_trunc('hour',now()) - interval '23 hours' group by s.kind
$$;
create function public.revant_security_summary() returns table(kind text, hits bigint)
language sql stable security invoker set search_path = '' as $$
  select * from revant_security.summary()
$$;
revoke all on function revant_security.signal(text), public.revant_security_signal(text),
  revant_security.summary(), public.revant_security_summary() from public, anon, authenticated;
grant execute on function revant_security.signal(text), public.revant_security_signal(text),
  revant_security.summary(), public.revant_security_summary() to service_role;
alter table revant_security.gate enable row level security;
alter table revant_security.signals enable row level security;
alter table revant_security.activity enable row level security;
alter table revant_security.events enable row level security;
alter table revant_security.recovery_checks enable row level security;
create policy recovery_read on revant_security.gate for select using (true);
commit;
