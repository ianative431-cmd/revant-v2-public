-- Super Admin only: assign one administrative role to an existing account.
-- Buyer/seller roles are preserved. Super Admin accounts cannot be demoted here.
create or replace function private.admin_set_member_role(
  p_user_id uuid,
  p_role public.user_role,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_old_roles text[];
  v_new_role text := case when p_role is null then null else p_role::text end;
begin
  if v_actor is null or not exists (
    select 1 from public.user_roles
    where user_id = v_actor and role = 'super_admin'::public.user_role
  ) then
    raise exception 'forbidden';
  end if;

  if p_user_id is null or p_user_id = v_actor then
    raise exception 'invalid_target';
  end if;

  if p_note is not null and length(trim(p_note)) > 500 then
    raise exception 'note_too_long';
  end if;

  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'user_not_found';
  end if;

  if exists (
    select 1 from public.user_roles
    where user_id = p_user_id and role = 'super_admin'::public.user_role
  ) then
    raise exception 'super_admin_protected';
  end if;

  if p_role is not null and p_role not in (
    'admin'::public.user_role,
    'moderator'::public.user_role,
    'finance_admin'::public.user_role,
    'support_admin'::public.user_role,
    'kyc_admin'::public.user_role,
    'catalog_admin'::public.user_role,
    'associate'::public.user_role
  ) then
    raise exception 'invalid_admin_role';
  end if;

  select coalesce(array_agg(role::text order by role::text), array[]::text[])
    into v_old_roles
  from public.user_roles
  where user_id = p_user_id
    and role in (
      'admin'::public.user_role,
      'moderator'::public.user_role,
      'finance_admin'::public.user_role,
      'support_admin'::public.user_role,
      'kyc_admin'::public.user_role,
      'catalog_admin'::public.user_role,
      'associate'::public.user_role
    );

  if p_role is not null and v_old_roles = array[p_role::text] then
    return;
  end if;
  if p_role is null and cardinality(v_old_roles) = 0 then
    return;
  end if;

  delete from public.user_roles
  where user_id = p_user_id
    and role in (
      'admin'::public.user_role,
      'moderator'::public.user_role,
      'finance_admin'::public.user_role,
      'support_admin'::public.user_role,
      'kyc_admin'::public.user_role,
      'catalog_admin'::public.user_role,
      'associate'::public.user_role
    );

  if p_role is not null then
    insert into public.user_roles(user_id, role) values (p_user_id, p_role);
  end if;

  insert into public.admin_actions(admin_id, action, target_type, target_id, reason, metadata)
  values (
    v_actor,
    case when p_role is null then 'revoke_admin_role' else 'assign_admin_role' end,
    'user',
    p_user_id,
    nullif(trim(p_note), ''),
    jsonb_build_object('previous_roles', to_jsonb(v_old_roles), 'new_role', v_new_role)
  );

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, description, metadata)
  values (
    v_actor,
    'role_change'::public.audit_action,
    'user',
    p_user_id,
    case when p_role is null then 'Administrative access removed' else 'Administrative role assigned' end,
    jsonb_build_object('previous_roles', to_jsonb(v_old_roles), 'new_role', v_new_role)
  );
end;
$function$;

create or replace function public.admin_set_member_role(
  p_user_id uuid,
  p_role public.user_role,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or not exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = 'super_admin'::public.user_role
  ) then
    raise exception 'forbidden';
  end if;
  if p_role = 'associate'::public.user_role then
    raise exception 'admin_access_key_required';
  end if;
  perform private.admin_set_member_role(p_user_id, p_role, p_note);
end;
$function$;

revoke all on function private.admin_set_member_role(uuid, public.user_role, text) from public, anon, authenticated;
revoke all on function public.admin_set_member_role(uuid, public.user_role, text) from public, anon;
grant execute on function public.admin_set_member_role(uuid, public.user_role, text) to authenticated;
