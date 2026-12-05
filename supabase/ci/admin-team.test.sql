\set ON_ERROR_STOP on

-- Seed the Admin role's real operational scope for this isolated PostgreSQL test.
insert into public.role_permissions(role, permission_id)
select 'admin'::public.user_role, p.id
from public.permissions p
where p.key in (
  'users.view','users.manage','products.view','products.manage',
  'shops.view','shops.manage','catalog.manage','support.manage',
  'marketing.manage','team.manage'
)
on conflict do nothing;

insert into auth.users(id,email,email_confirmed_at) values
 ('00000000-0000-4000-8000-000000000001','admin-owner@revant.test',now()),
 ('00000000-0000-4000-8000-000000000002','team-member@revant.test',now()),
 ('00000000-0000-4000-8000-000000000003','other-admin@revant.test',now()),
 ('00000000-0000-4000-8000-000000000004','another-member@revant.test',now()),
 ('00000000-0000-4000-8000-000000000005','admin-target@revant.test',now()),
 ('00000000-0000-4000-8000-000000000006','unverified@revant.test',null);

insert into public.user_roles(user_id,role) values
 ('00000000-0000-4000-8000-000000000001','admin'),
 ('00000000-0000-4000-8000-000000000003','admin'),
 ('00000000-0000-4000-8000-000000000005','admin');

do $$ begin
  if has_table_privilege('authenticated','public.admin_teams','SELECT')
    or has_table_privilege('authenticated','public.admin_team_members','SELECT')
    or has_table_privilege('authenticated','public.admin_team_permissions','SELECT')
    or has_table_privilege('authenticated','public.admin_team_invites','SELECT') then
    raise exception 'authenticated clients can directly read private Admin team tables';
  end if;
  if to_regprocedure('public.admin_team_add_member(uuid,text[])') is not null then
    raise exception 'legacy direct-add RPC is still available';
  end if;
end $$;

-- The Admin owner creates an email-bound invite. Only the token hash is stored.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  if not public.current_user_has_permission('team.manage') then raise exception 'Admin owner lacks team.manage'; end if;
end $$;
select set_config('revant.test_member_invite_id',public.admin_team_create_invite(
  'team-member@revant.test',
  array['users.view','products.manage']::text[],
  repeat('a',64)
)::text,false);
select set_config('revant.test_unverified_invite_id',public.admin_team_create_invite(
  'unverified@revant.test',
  array['users.view']::text[],
  repeat('b',64)
)::text,false);
select set_config('revant.test_admin_invite_id',public.admin_team_create_invite(
  'admin-target@revant.test',
  array['users.view']::text[],
  repeat('c',64)
)::text,false);
select set_config('revant.test_revoked_invite_id',public.admin_team_create_invite(
  'another-member@revant.test',
  array['users.view']::text[],
  repeat('d',64)
)::text,false);
reset role;
commit;

do $$ begin
  if exists(select 1 from public.admin_team_invites where token_hash !~ '^[a-f0-9]{64}$') then
    raise exception 'invite token hash was not stored safely';
  end if;
  if (select count(*) from public.admin_team_invites where token_hash in (repeat('a',64),repeat('b',64),repeat('c',64),repeat('d',64))) <> 4 then
    raise exception 'expected invite token hashes were not stored';
  end if;
end $$;

-- A different verified account cannot accept an invite addressed to someone else.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  begin
    perform public.admin_team_accept_invite(repeat('a',64));
    raise exception 'wrong email unexpectedly accepted the invitation';
  exception when others then
    if sqlerrm = 'wrong email unexpectedly accepted the invitation' then raise; end if;
    if sqlerrm <> 'invite_email_mismatch' then raise; end if;
  end;
end $$;
reset role;
commit;

-- The intended verified account accepts and receives only the invited permissions.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
select public.admin_team_accept_invite(repeat('a',64));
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
  if not exists(select 1 from public.admin_team_invites where email='team-member@revant.test' and status='accepted' and accepted_by='00000000-0000-4000-8000-000000000002') then
    raise exception 'accepted invite was not marked as used';
  end if;
  if not exists(select 1 from public.admin_team_members where user_id='00000000-0000-4000-8000-000000000002' and status='active') then
    raise exception 'active team membership was not created';
  end if;
end $$;

-- The one-time token cannot be accepted twice.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  begin
    perform public.admin_team_accept_invite(repeat('a',64));
    raise exception 'used invite token unexpectedly worked twice';
  exception when others then
    if sqlerrm = 'used invite token unexpectedly worked twice' then raise; end if;
    if sqlerrm <> 'invite_invalid_or_expired' then raise; end if;
  end;
  if not public.current_user_is_admin_team_member() then raise exception 'accepted member was not recognized'; end if;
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
    perform public.admin_team_create_invite('someone@revant.test',array['users.view']::text[],repeat('e',64));
    raise exception 'team member unexpectedly created another invitation';
  exception when others then
    if sqlerrm = 'team member unexpectedly created another invitation' then raise; end if;
    if sqlerrm <> 'forbidden' then raise; end if;
  end;
end $$;
reset role;
commit;

-- A collaborator cannot retain a permission after the Admin owner loses it.
insert into public.admin_user_permission_overrides(user_id,permission_id,granted,changed_by,note)
select '00000000-0000-4000-8000-000000000001',p.id,false,'00000000-0000-4000-8000-000000000001','CI owner permission revocation'
from public.permissions p where p.key='users.view'
on conflict (user_id,permission_id) do update set granted=false,changed_by=excluded.changed_by,note=excluded.note;
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1"}',true);
do $permission_test$ begin
  if public.current_user_has_permission('users.view') then
    raise exception 'team member retained a permission revoked from the owner';
  end if;
  if not public.current_user_has_permission('products.manage') then
    raise exception 'unrevoked owner permission was unexpectedly removed';
  end if;
end $permission_test$;
reset role;
commit;
delete from public.admin_user_permission_overrides
where user_id='00000000-0000-4000-8000-000000000001'
  and permission_id=(select id from public.permissions where key='users.view');

-- An unverified email and an existing Admin account cannot accept invitations.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000006',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000006","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  begin
    perform public.admin_team_accept_invite(repeat('b',64));
    raise exception 'unverified email unexpectedly accepted an invitation';
  exception when others then
    if sqlerrm = 'unverified email unexpectedly accepted an invitation' then raise; end if;
    if sqlerrm <> 'email_not_verified' then raise; end if;
  end;
end $$;
reset role;
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000005',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000005","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  begin
    perform public.admin_team_accept_invite(repeat('c',64));
    raise exception 'existing Admin account unexpectedly joined another Admin team';
  exception when others then
    if sqlerrm = 'existing Admin account unexpectedly joined another Admin team' then raise; end if;
    if sqlerrm <> 'admin_account_not_eligible' then raise; end if;
  end;
end $$;
reset role;
commit;

-- A different Admin cannot revoke another Admin's pending invitation.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  begin
    perform public.admin_team_revoke_invite(current_setting('revant.test_revoked_invite_id')::uuid);
    raise exception 'another Admin unexpectedly revoked this invitation';
  exception when others then
    if sqlerrm = 'another Admin unexpectedly revoked this invitation' then raise; end if;
    if sqlerrm <> 'invalid_target' then raise; end if;
  end;
end $$;
reset role;
commit;

-- The owner cannot grant sensitive permissions and can revoke their own pending invitation.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  begin
    perform public.admin_team_create_invite('finance@revant.test',array['finance.view']::text[],repeat('f',64));
    raise exception 'Admin owner unexpectedly invited a finance permission';
  exception when others then
    if sqlerrm = 'Admin owner unexpectedly invited a finance permission' then raise; end if;
    if sqlerrm <> 'permission_outside_admin_scope' then raise; end if;
  end;
end $$;
select public.admin_team_revoke_invite(current_setting('revant.test_revoked_invite_id')::uuid);
reset role;
commit;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000004","role":"authenticated","aal":"aal1"}',true);
do $$ begin
  begin
    perform public.admin_team_accept_invite(repeat('d',64));
    raise exception 'revoked invite unexpectedly accepted';
  exception when others then
    if sqlerrm = 'revoked invite unexpectedly accepted' then raise; end if;
    if sqlerrm <> 'invite_invalid_or_expired' then raise; end if;
  end;
end $$;
reset role;
commit;

-- Another Admin cannot edit the accepted member. The owner can suspend and remove them.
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
  if not exists(select 1 from public.admin_actions where action in ('admin_team_invite_created','admin_team_invite_accepted','admin_team_invite_revoked','admin_team_member_removed')) then
    raise exception 'Admin team actions were not audited';
  end if;
end $$;

select 'Admin-owned team invitation and isolation tests passed' as result;
