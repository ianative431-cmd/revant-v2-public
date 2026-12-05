-- Key-issued Admin accounts. Plaintext keys are never stored; sessions are bound to Supabase Auth session_id.
create table if not exists public.admin_access_identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  username text not null check (char_length(btrim(username)) between 2 and 60),
  username_normalized text not null unique check (char_length(username_normalized) between 2 and 60),
  access_key_salt text not null check (access_key_salt ~ '^[a-f0-9]{48}$'),
  access_key_digest text not null check (access_key_digest ~ '^[a-f0-9]{64}$'),
  active boolean not null default true,
  created_by uuid not null references auth.users(id),
  updated_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked_at timestamptz
);
create table if not exists public.admin_access_sessions (
  id uuid primary key default gen_random_uuid(),
  identity_id uuid not null references public.admin_access_identities(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists admin_access_sessions_user_session_idx
  on public.admin_access_sessions(user_id, session_id) where revoked_at is null;
alter table public.admin_access_identities enable row level security;
alter table public.admin_access_sessions enable row level security;
revoke all on table public.admin_access_identities from public, anon, authenticated;
revoke all on table public.admin_access_sessions from public, anon, authenticated;
grant all on table public.admin_access_identities to service_role;
grant all on table public.admin_access_sessions to service_role;

-- Only the dedicated key-issuance RPC may assign the associate role.
create or replace function public.admin_issue_member_access(
  p_user_id uuid, p_username text, p_username_normalized text,
  p_access_key_salt text, p_access_key_digest text
)
returns uuid language plpgsql security definer set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid(); v_identity_id uuid; v_existing_id uuid; v_action text;
begin
  if v_actor is null or not exists (select 1 from public.user_roles where user_id=v_actor and role='super_admin'::public.user_role) then raise exception 'forbidden'; end if;
  if (select auth.jwt()->>'aal') is distinct from 'aal2' or not private.is_current_super_admin_device_trusted() then raise exception 'forbidden'; end if;
  if p_user_id is null or p_user_id=v_actor then raise exception 'invalid_target'; end if;
  if not exists(select 1 from auth.users where id=p_user_id) then raise exception 'user_not_found'; end if;
  if exists(select 1 from public.user_roles where user_id=p_user_id and role='super_admin'::public.user_role) then raise exception 'super_admin_protected'; end if;
  if p_username is null or char_length(btrim(p_username)) not between 2 and 60 or p_username_normalized is null or char_length(p_username_normalized) not between 2 and 60 then raise exception 'invalid_username'; end if;
  if p_access_key_salt is null or p_access_key_salt !~ '^[a-f0-9]{48}$' or p_access_key_digest is null or p_access_key_digest !~ '^[a-f0-9]{64}$' then raise exception 'invalid_access_key_digest'; end if;
  if exists(select 1 from public.super_admin_identities s where s.first_name_normalized=p_username_normalized and s.last_name_normalized='super admin') then raise exception 'username_reserved'; end if;
  if exists(select 1 from public.admin_access_identities a where a.username_normalized=p_username_normalized and a.user_id<>p_user_id) then raise exception 'username_taken'; end if;
  select id into v_existing_id from public.admin_access_identities where user_id=p_user_id for update;
  v_action:=case when v_existing_id is null then 'issue_admin_access_key' else 'rotate_admin_access_key' end;
  perform private.admin_set_member_role(p_user_id,'associate'::public.user_role,'Accès Admin par clé généré depuis le Super Admin');
  insert into public.admin_access_identities(user_id,username,username_normalized,access_key_salt,access_key_digest,active,created_by,updated_by,revoked_at,updated_at)
  values(p_user_id,btrim(p_username),p_username_normalized,p_access_key_salt,p_access_key_digest,true,v_actor,v_actor,null,now())
  on conflict(user_id) do update set username=excluded.username,username_normalized=excluded.username_normalized,access_key_salt=excluded.access_key_salt,access_key_digest=excluded.access_key_digest,active=true,updated_by=v_actor,revoked_at=null,updated_at=now()
  returning id into v_identity_id;
  update public.admin_access_sessions set revoked_at=now() where identity_id=v_identity_id and revoked_at is null;
  insert into public.admin_actions(admin_id,action,target_type,target_id,reason,metadata)
  values(v_actor,v_action,'user',p_user_id,'Clé d’accès Admin générée ou renouvelée',jsonb_build_object('username',btrim(p_username),'identity_id',v_identity_id,'withdrawals_locked',true));
  return v_identity_id;
end;
$function$;
revoke all on function public.admin_issue_member_access(uuid,text,text,text,text) from public,anon;
grant execute on function public.admin_issue_member_access(uuid,text,text,text,text) to authenticated;

create or replace function public.admin_revoke_member_access(p_user_id uuid)
returns void language plpgsql security definer set search_path = ''
as $function$
declare v_actor uuid:=auth.uid(); v_identity_id uuid;
begin
  if v_actor is null or not exists(select 1 from public.user_roles where user_id=v_actor and role='super_admin'::public.user_role) then raise exception 'forbidden'; end if;
  if (select auth.jwt()->>'aal') is distinct from 'aal2' or not private.is_current_super_admin_device_trusted() then raise exception 'forbidden'; end if;
  if p_user_id is null or p_user_id=v_actor then raise exception 'invalid_target'; end if;
  select id into v_identity_id from public.admin_access_identities where user_id=p_user_id for update;
  if v_identity_id is null then return; end if;
  update public.admin_access_identities set active=false,revoked_at=now(),updated_by=v_actor,updated_at=now() where id=v_identity_id;
  update public.admin_access_sessions set revoked_at=now() where identity_id=v_identity_id and revoked_at is null;
  delete from public.admin_user_permission_overrides where user_id=p_user_id;
  perform private.admin_set_member_role(p_user_id,null,'Accès Admin par clé révoqué depuis le Super Admin');
  insert into public.admin_actions(admin_id,action,target_type,target_id,reason,metadata)
  values(v_actor,'revoke_admin_access_key','user',p_user_id,'Accès Admin révoqué',jsonb_build_object('identity_id',v_identity_id,'sessions_revoked',true));
end;
$function$;
revoke all on function public.admin_revoke_member_access(uuid) from public,anon;
grant execute on function public.admin_revoke_member_access(uuid) to authenticated;

-- Marketing is independent from catalogue administration. Associate receives a safe default set.
insert into public.permissions(key,description) values('marketing.manage','Manage Revant marketing campaigns and sponsored placements') on conflict(key) do update set description=excluded.description;
insert into public.role_permissions(role,permission_id)
select r.role::public.user_role,p.id from (values('associate'),('admin'),('catalog_admin')) as r(role)
join public.permissions p on p.key='marketing.manage' on conflict do nothing;
insert into public.role_permissions(role,permission_id)
select 'associate'::public.user_role,p.id from public.permissions p where p.key in ('users.view','users.manage') on conflict do nothing;

-- Effective permissions include individual overrides. Any account ever bound to an Admin key can never manage payouts.
create or replace function public.current_user_has_permission(p_permission_key text)
returns boolean language sql stable security definer set search_path to ''
as $function$
 select case
  when exists(select 1 from public.user_roles ur where ur.user_id=(select auth.uid()) and ur.role='super_admin'::public.user_role) then true
  when p_permission_key='payouts.manage' and (exists(select 1 from public.admin_access_identities a where a.user_id=(select auth.uid())) or exists(select 1 from public.user_roles ur where ur.user_id=(select auth.uid()) and ur.role='associate'::public.user_role)) then false
  when not exists(select 1 from public.user_roles ur where ur.user_id=(select auth.uid()) and ur.role in ('admin'::public.user_role,'moderator'::public.user_role,'finance_admin'::public.user_role,'support_admin'::public.user_role,'kyc_admin'::public.user_role,'catalog_admin'::public.user_role,'associate'::public.user_role)) then false
  else coalesce(
   (select o.granted from public.admin_user_permission_overrides o join public.permissions p on p.id=o.permission_id where o.user_id=(select auth.uid()) and p.key=p_permission_key limit 1),
   exists(select 1 from public.user_roles ur join public.role_permissions rp on rp.role=ur.role join public.permissions p on p.id=rp.permission_id where ur.user_id=(select auth.uid()) and p.key=p_permission_key)
  ) end;
$function$;
revoke all on function public.current_user_has_permission(text) from public,anon;
grant execute on function public.current_user_has_permission(text) to authenticated,service_role;
create or replace function public.current_user_permission_keys()
returns text[] language sql stable security definer set search_path to ''
as $function$ select coalesce(array_agg(p.key order by p.key),array[]::text[]) from public.permissions p where public.current_user_has_permission(p.key); $function$;
revoke all on function public.current_user_permission_keys() from public,anon;
grant execute on function public.current_user_permission_keys() to authenticated,service_role;

-- The Super Admin cannot override the payout lock for a key-bound account or associate role.
create or replace function public.admin_set_member_permission_override(p_user_id uuid,p_permission_key text,p_granted boolean,p_note text default null)
returns void language plpgsql security definer set search_path to ''
as $function$
declare v_actor uuid:=auth.uid(); v_permission_id bigint; v_old_granted boolean; v_old_exists boolean;
begin
 if v_actor is null or not exists(select 1 from public.user_roles ur where ur.user_id=v_actor and ur.role='super_admin'::public.user_role) then raise exception 'forbidden'; end if;
 if (select auth.jwt()->>'aal') is distinct from 'aal2' or not private.is_current_super_admin_device_trusted() then raise exception 'forbidden'; end if;
 if p_user_id is null or p_user_id=v_actor then raise exception 'invalid_target'; end if;
 if p_note is not null and length(trim(p_note))>500 then raise exception 'note_too_long'; end if;
 if exists(select 1 from public.user_roles ur where ur.user_id=p_user_id and ur.role='super_admin'::public.user_role) then raise exception 'super_admin_protected'; end if;
 if not exists(select 1 from public.user_roles ur where ur.user_id=p_user_id and ur.role in ('admin'::public.user_role,'moderator'::public.user_role,'finance_admin'::public.user_role,'support_admin'::public.user_role,'kyc_admin'::public.user_role,'catalog_admin'::public.user_role,'associate'::public.user_role)) then raise exception 'invalid_admin_target'; end if;
 if trim(p_permission_key)='payouts.manage' and p_granted is true and (exists(select 1 from public.admin_access_identities a where a.user_id=p_user_id) or exists(select 1 from public.user_roles ur where ur.user_id=p_user_id and ur.role='associate'::public.user_role)) then raise exception 'payouts_locked_for_admin_access_identity'; end if;
 select p.id into v_permission_id from public.permissions p where p.key=trim(p_permission_key); if v_permission_id is null then raise exception 'permission_not_found'; end if;
 select o.granted into v_old_granted from public.admin_user_permission_overrides o where o.user_id=p_user_id and o.permission_id=v_permission_id; v_old_exists:=found;
 if p_granted is null then delete from public.admin_user_permission_overrides where user_id=p_user_id and permission_id=v_permission_id;
 else insert into public.admin_user_permission_overrides(user_id,permission_id,granted,changed_by,note,updated_at) values(p_user_id,v_permission_id,p_granted,v_actor,nullif(trim(p_note),''),now()) on conflict(user_id,permission_id) do update set granted=excluded.granted,changed_by=excluded.changed_by,note=excluded.note,updated_at=now(); end if;
 insert into public.admin_actions(admin_id,action,target_type,target_id,reason,metadata) values(v_actor,'set_member_permission_override','user',p_user_id,nullif(trim(p_note),''),jsonb_build_object('permission_key',trim(p_permission_key),'previous_override_exists',v_old_exists,'previous_granted',v_old_granted,'granted',p_granted,'reset_to_role_default',p_granted is null));
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,description,metadata) values(v_actor,'permission_change'::public.audit_action,'user',p_user_id,case when p_granted is null then 'Permission individuelle réinitialisée' when p_granted then 'Permission individuelle accordée' else 'Permission individuelle retirée' end,jsonb_build_object('permission_key',trim(p_permission_key),'previous_override_exists',v_old_exists,'previous_granted',v_old_granted,'granted',p_granted,'reset_to_role_default',p_granted is null));
end;
$function$;
revoke all on function public.admin_set_member_permission_override(uuid,text,boolean,text) from public,anon,authenticated;
grant execute on function public.admin_set_member_permission_override(uuid,text,boolean,text) to authenticated;

-- Finance totals may be visible if explicitly granted, but payout rows are not disclosed to key-bound accounts.
create or replace function public.admin_finance_snapshot()
returns jsonb language plpgsql security definer set search_path to ''
as $function$
declare v_snapshot jsonb;
begin
 if not public.current_user_has_permission('finance.view') then raise exception 'forbidden'; end if;
 v_snapshot:=private.admin_finance_snapshot();
 if exists(select 1 from public.admin_access_identities a where a.user_id=(select auth.uid())) or exists(select 1 from public.user_roles ur where ur.user_id=(select auth.uid()) and ur.role='associate'::public.user_role) then v_snapshot:=jsonb_set(v_snapshot,'{payouts}','[]'::jsonb,true); end if;
 return v_snapshot;
end;
$function$;
revoke all on function public.admin_finance_snapshot() from public,anon;
grant execute on function public.admin_finance_snapshot() to authenticated,service_role;

-- Both public payout mutation RPCs check the hard permission lock before calling private implementations.
create or replace function public.admin_finalize_payout(p_payout_id uuid,p_action text,p_transfer_reference text default null,p_reason text default null)
returns void language plpgsql security definer set search_path to ''
as $function$ begin if not public.current_user_has_permission('payouts.manage') then raise exception 'forbidden'; end if; perform private.admin_finalize_payout(p_payout_id,p_action,p_transfer_reference,p_reason); end; $function$;
revoke all on function public.admin_finalize_payout(uuid,text,text,text) from public,anon;
grant execute on function public.admin_finalize_payout(uuid,text,text,text) to authenticated,service_role;
create or replace function public.admin_update_payout(p_payout_id uuid,p_action text,p_reason text default null)
returns void language plpgsql security definer set search_path to ''
as $function$ begin if not public.current_user_has_permission('payouts.manage') then raise exception 'forbidden'; end if; perform private.admin_update_payout(p_payout_id,p_action,p_reason); end; $function$;
revoke all on function public.admin_update_payout(uuid,text,text) from public,anon;
grant execute on function public.admin_update_payout(uuid,text,text) to authenticated,service_role;
revoke all on function private.admin_update_payout(uuid,text,text) from public,anon,authenticated;
revoke all on function private.admin_finalize_payout(uuid,text,text,text) from public,anon,authenticated;
