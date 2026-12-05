\set ON_ERROR_STOP on

-- Give the Admin owner only the operational rights that the production Admin role has.
insert into public.role_permissions(role, permission_id)
select 'admin'::public.user_role, p.id
from public.permissions p
where p.key in (
  'users.view','users.manage','products.view','products.manage',
  'shops.view','shops.manage','catalog.manage','support.manage',
  'whatsapp.manage','marketing.manage','team.manage'
)
on conflict do nothing;

insert into auth.users(id,email,email_confirmed_at) values
 ('00000000-0000-4000-8000-000000000001','admin-owner@revant.test',now()),
 ('00000000-0000-4000-8000-000000000002','team-member@revant.test',now()),
 ('00000000-0000-4000-8000-000000000003','other-admin@revant.test',now()),
 ('00000000-0000-4000-8000-000000000004','another-member@revant.test',now()),
 ('00000000-0000-4000-8000-000000000005','admin-target@revant.test',now());

insert into public.user_roles(user_id,role) values
 ('00000000-0000-4000-8000-000000000001','admin'),
 ('00000000-0000-4000-8000-000000000003','admin'),
 ('00000000-0000-4000-8000-000000000005','admin');

do $$ begin
  if has_table_privilege('authenticated','public.admin_teams','SELECT')
    or has_table_privilege('authenticated','public.admin_team_members','SELECT')
    or has_table_privilege('authenticated','public.admin_team_permissions','SELECT') then
    raise exception 'authenticated clients can directly read private Admin team tables';
  end if;
end $$;

-- An Admin owner creates a team member using an existing Revant account.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if not public.current_user_has_permission('team.manage') then raise exception 'Admin owner lacks team.manage'; end if;
end $$;
select public.admin_team_add_member(
  '00000000-0000-4000-8000-000000000002',
  array['users.view','products.manage']::text[]
);
reset role;
commit;

select set_config('revant.test_member_id',(
  select id::text from public.admin_team_members
  where user_id='00000000-0000-4000-8000-000000000002'
),false);

do $$ begin
  if exists(select 1 from public.user_roles where user_id='00000000-0000-4000-8000-000000000002') then
    raise exception 'team member received a global role';
  end if;
  if not exists(select 1 from public.admin_team_members where user_id='00000000-0000-4000-8000-000000000002' and status='active') then
    raise exception 'team membership was not created';
  end if;
end $$;

-- The collaborator gets only the two selected operational permissions.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if not public.current_user_is_admin_team_member() then raise exception 'active team member was not recognized'; end if;
  if not public.current_user_has_permission('users.view') then raise exception 'assigned users.view permission missing'; end if;
  if not public.current_user_has_permission('products.manage') then raise exception 'assigned products.manage permission missing'; end if;
  if public.current_user_has_permission('team.manage') then raise exception 'team member can manage the owner team'; end if;
  if public.current_user_has_permission('finance.view')
    or public.current_user_has_permission('finance.manage')
    or public.current_user_has_permission('payouts.manage')
    or public.current_user_has_permission('kyc.manage')
    or public.current_user_has_permission('audit.view')
    or public.current_user_has_permission('settings.manage') then
    raise exception 'sensitive permission leaked to team member';
  end if;
  if public.current_user_has_permission('shops.manage') then raise exception 'unassigned operational permission leaked'; end if;
  begin
    perform public.admin_team_add_member('00000000-0000-4000-8000-000000000004',array['users.view']::text[]);
    raise exception 'team member unexpectedly added another user';
  exception when others then
    if sqlerrm = 'team member unexpectedly added another user' then raise; end if;
    if sqlerrm <> 'forbidden' then raise; end if;
  end;
end $$;
reset role;
commit;

-- Another Admin cannot edit a member owned by the first Admin.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  begin
    perform public.admin_team_set_member_status(current_setting('revant.test_member_id')::uuid,'suspended');
    raise exception 'another Admin unexpectedly changed this team member';
  exception when others then
    if sqlerrm = 'another Admin unexpectedly changed this team member' then raise; end if;
    if sqlerrm <> 'invalid_target' then raise; end if;
  end;
end $$;
reset role;
commit;

-- The owner cannot add another Admin account or grant sensitive permissions.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  begin
    perform public.admin_team_add_member('00000000-0000-4000-8000-000000000005',array['users.view']::text[]);
    raise exception 'Admin owner unexpectedly added an existing Admin';
  exception when others then
    if sqlerrm = 'Admin owner unexpectedly added an existing Admin' then raise; end if;
    if sqlerrm <> 'admin_account_not_eligible' then raise; end if;
  end;
  begin
    perform public.admin_team_update_member_permissions(current_setting('revant.test_member_id')::uuid,array['finance.view']::text[]);
    raise exception 'Admin owner unexpectedly granted finance.view';
  exception when others then
    if sqlerrm = 'Admin owner unexpectedly granted finance.view' then raise; end if;
    if sqlerrm <> 'permission_outside_admin_scope' then raise; end if;
  end;
end $$;
reset role;
commit;

-- Suspension and removal immediately remove all Admin access without touching the user's own account.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
select public.admin_team_set_member_status(current_setting('revant.test_member_id')::uuid,'suspended');
reset role;
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if public.current_user_is_admin_team_member() or public.current_user_has_permission('users.view') then
    raise exception 'suspended member retained Admin access';
  end if;
end $$;
reset role;
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
select public.admin_team_remove_member(current_setting('revant.test_member_id')::uuid);
reset role;
commit;

do $$ begin
  if exists(select 1 from public.admin_team_members where user_id='00000000-0000-4000-8000-000000000002') then
    raise exception 'removed member still has a team membership';
  end if;
  if exists(select 1 from public.user_roles where user_id='00000000-0000-4000-8000-000000000002') then
    raise exception 'removal modified or created a global role';
  end if;
  if not exists(select 1 from public.admin_actions where action in ('admin_team_member_added','admin_team_member_removed')) then
    raise exception 'Admin team actions were not audited';
  end if;
end $$;

select 'Admin-owned team isolation tests passed' as result;
