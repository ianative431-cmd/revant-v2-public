begin;
select set_config('test.original',session_user,true);
create role operator_one login;
create role operator_two login;
grant usage on schema revant_security to operator_one, operator_two;
grant execute on function revant_security.approve_resume(uuid) to operator_one, operator_two;
grant select on revant_security.gate to operator_one, operator_two;
grant execute on function revant_security.verify_recovery() to operator_one, operator_two;
set local role anon;
do $$
begin
  assert public.revant_access_state() is distinct from 'open';
  perform set_config('request.path','/rpc/revant_access_state',true);
  perform revant_security.guard();
  assert public.revant_access_state() = 'open';
  assert (select count(*) from storage.objects) = 1;
  assert not has_function_privilege('anon','public.revant_security_signal(text)','execute');
  perform set_config('request.jwt.claims','{"role":"authenticated","aal":"aal1"}',true);
  perform set_config('request.path','/rpc/admin_operation',true);
  perform revant_security.check_lock();
  begin
    perform revant_security.guard();
    raise exception 'accepted admin operation without MFA';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims','{}',true);
end $$;
reset role;
do $$
declare
  actor uuid := '10000000-0000-4000-8000-000000000001';
  sid uuid := '20000000-0000-4000-8000-000000000001';
  r text;
begin
  foreach r in array array['anon','authenticated','service_role'] loop
    assert not has_function_privilege(r,'revant_security.approve_resume(uuid)','execute');
    assert not has_table_privilege(r,'revant_security.gate','update');
    assert not has_table_privilege(r,'revant_security.events','delete');
    if r <> 'service_role' then
      assert not has_function_privilege(r,'public.revant_emergency_stop(uuid,uuid)','execute');
      assert not has_function_privilege(r,'revant_security.stop(uuid,uuid)','execute');
    end if;
  end loop;
  begin
    perform public.revant_emergency_stop(actor,'20000000-0000-4000-8000-000000000002');
    raise exception 'accepted AAL1';
  exception when insufficient_privilege then null; end;
  update public.profiles set is_suspended=true;
  begin
    perform public.revant_emergency_stop(actor,sid);
    raise exception 'accepted suspended user';
  exception when insufficient_privilege then null; end;
  update public.profiles set is_suspended=false;
  update public.user_roles set role='admin';
  begin
    perform public.revant_emergency_stop(actor,sid);
    raise exception 'accepted ordinary admin';
  exception when insufficient_privilege then null; end;
  update public.user_roles set role='super_admin';
end $$;
do $$ begin
  assert not public.revant_recovery_ready();
  begin
    perform public.revant_emergency_stop('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001');
    raise exception 'stop accepted without recovery';
  exception when insufficient_privilege then null; end;
end $$;
set local session authorization operator_one;
select revant_security.verify_recovery();
select revant_security.verify_recovery();
select set_config('session_authorization',current_setting('test.original'),true);
reset role;
do $$ begin assert not public.revant_recovery_ready(); end $$;
set local session authorization operator_two;
select revant_security.verify_recovery();
select set_config('session_authorization',current_setting('test.original'),true);
reset role;
do $$ begin assert public.revant_recovery_ready(); end $$;
revoke execute on function revant_security.approve_resume(uuid) from operator_two;
do $$ begin assert not public.revant_recovery_ready(); end $$;
grant execute on function revant_security.approve_resume(uuid) to operator_two;
set local role service_role;
do $$
declare incident uuid;
begin
  perform public.revant_security_signal('decoy');
  perform public.revant_security_signal('decoy');
  assert (select hits from public.revant_security_summary() where kind = 'decoy') = 2;
  incident := public.revant_emergency_stop('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001');
  assert incident = public.revant_emergency_stop('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001');
  perform set_config('test.incident',incident::text,true);
  perform set_config('request.path','/orders',true);
  begin
    perform revant_security.guard();
    raise exception 'accepted request during stop';
  exception when sqlstate 'PT503' then null; end;
end $$;
reset role;
set local role authenticated;
do $$
begin
  perform set_config('request.path','/rpc/revant_access_state',true);
  perform revant_security.guard();
  assert public.revant_access_state() = 'stopped';
  assert (select count(*) from storage.objects) = 0;
  assert (select count(*) from public.notifications) = 0;
end $$;
reset role;
do $$ begin
  assert (select count(*) from revant_security.events where event='stop') = 1;
  assert not exists(select 1 from public.admin_access_sessions where revoked_at is null);
end $$;
set local session authorization operator_one;
do $$ begin
  assert not revant_security.approve_resume(current_setting('test.incident')::uuid);
  assert not revant_security.approve_resume(current_setting('test.incident')::uuid);
end $$;
select set_config('session_authorization',current_setting('test.original'),true);
reset role;
set local session authorization operator_two;
do $$ begin
  assert revant_security.approve_resume(current_setting('test.incident')::uuid);
end $$;
select set_config('session_authorization',current_setting('test.original'),true);
reset role;
do $$ begin
  perform set_config('request.jwt.claims','{"role":"authenticated","sub":"10000000-0000-4000-8000-000000000001","session_id":"20000000-0000-4000-8000-000000000001"}',true);
  assert revant_security.access_state() = 'expired';
  perform set_config('request.path','/orders',true);
  begin
    perform revant_security.guard();
    raise exception 'accepted old session';
  exception when sqlstate 'PT401' then null; end;
  perform set_config('request.jwt.claims','{"role":"authenticated","aal":"aal2","sub":"10000000-0000-4000-8000-000000000001","session_id":"20000000-0000-4000-8000-000000000001","amr":[]}',true);
  update auth.sessions set created_at=clock_timestamp() + interval '1 second';
  assert not public.revant_admin_visit();
  perform set_config('request.jwt.claims', jsonb_set(current_setting('request.jwt.claims')::jsonb,'{amr}',jsonb_build_array(jsonb_build_object('method','totp','timestamp',floor(extract(epoch from clock_timestamp())))))::text,true);
  assert public.revant_admin_visit();
  perform set_config('request.jwt.claims',jsonb_set(current_setting('request.jwt.claims')::jsonb,'{amr}','[]'::jsonb)::text,true);
  assert public.revant_admin_visit();
  update revant_security.activity set seen_at=now()-interval '16 minutes';
  assert not public.revant_admin_visit();
  assert revant_security.access_state() = 'open';
  perform revant_security.guard();
end $$;
rollback;
