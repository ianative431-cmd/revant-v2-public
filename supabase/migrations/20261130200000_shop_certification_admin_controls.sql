-- Dedicated, auditable Super Admin controls for shop certification and professional status.
-- Certification (blue) and Premium (gold) remain independent. KYC validates the seller identity;
-- it no longer automatically certifies every shop owned by that seller.

create or replace function private.admin_set_shop_certification(
  p_shop_id uuid,
  p_action text,
  p_note text
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_owner uuid;
  v_shop_status text;
  v_audit_action public.audit_action;
  v_description text;
begin
  if v_actor is null
     or not exists (
       select 1 from public.user_roles
       where user_id = v_actor and role = 'super_admin'
     )
     or not private.is_current_super_admin_device_trusted() then
    raise exception 'forbidden';
  end if;

  if p_action is null or p_action not in ('approve', 'revoke') then
    raise exception 'invalid_certification_action';
  end if;
  if p_note is null or char_length(trim(p_note)) not between 5 and 500 then
    raise exception 'certification_note_required';
  end if;

  select s.owner_id, s.status::text
    into v_owner, v_shop_status
  from public.shops s
  where s.id = p_shop_id
  for update;

  if not found then raise exception 'shop_not_found'; end if;

  if p_action = 'approve' then
    if v_shop_status <> 'active' then
      raise exception 'shop_not_active';
    end if;
    if not exists (
      select 1 from public.kyc_profiles k
      where k.user_id = v_owner and k.status = 'approved'
    ) then
      raise exception 'seller_kyc_required';
    end if;

    insert into public.certifications (
      shop_id, type, status, badge_label, badge_color, reviewed_by, reviewed_at
    )
    values (
      p_shop_id, 'shop'::public.certification_type, 'approved'::public.certification_status,
      'Boutique certifiée', '#2563EB', v_actor, now()
    )
    on conflict (shop_id, type) do update
      set status = 'approved'::public.certification_status,
          badge_label = 'Boutique certifiée',
          badge_color = '#2563EB',
          reviewed_by = v_actor,
          reviewed_at = now();

    v_audit_action := 'approve'::public.audit_action;
    v_description := 'Boutique certifiée par le Super Admin';
  else
    update public.certifications
      set status = 'revoked'::public.certification_status,
          badge_label = 'Boutique certifiée',
          badge_color = '#2563EB',
          reviewed_by = v_actor,
          reviewed_at = now()
    where shop_id = p_shop_id and type = 'shop'::public.certification_type;

    if not found then raise exception 'certification_not_found'; end if;
    v_audit_action := 'update'::public.audit_action;
    v_description := 'Certification de boutique révoquée par le Super Admin';
  end if;

  insert into public.admin_actions(admin_id, action, target_type, target_id, reason, metadata)
  values (
    v_actor,
    case when p_action = 'approve' then 'certify_shop' else 'revoke_shop_certification' end,
    'shop', p_shop_id, trim(p_note),
    jsonb_build_object('certification_type', 'shop', 'decision', p_action)
  );

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, description, metadata)
  values (
    v_actor, v_audit_action, 'shop', p_shop_id, v_description,
    jsonb_build_object('certification_type', 'shop', 'decision', p_action, 'reason', trim(p_note))
  );
end;
$function$;

create or replace function public.admin_set_shop_certification(
  p_shop_id uuid,
  p_action text,
  p_note text
)
returns void
language plpgsql
security invoker
set search_path to ''
as $function$
begin
  perform private.admin_set_shop_certification(p_shop_id, p_action, p_note);
end;
$function$;

revoke all on function private.admin_set_shop_certification(uuid, text, text) from public, anon;
grant execute on function private.admin_set_shop_certification(uuid, text, text) to authenticated, service_role;
revoke all on function public.admin_set_shop_certification(uuid, text, text) from public, anon;
grant execute on function public.admin_set_shop_certification(uuid, text, text) to authenticated, service_role;


create or replace function private.admin_set_shop_professional_status(
  p_shop_id uuid,
  p_is_pro boolean,
  p_note text
)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_owner uuid;
  v_old_value boolean;
  v_shop_status text;
begin
  if v_actor is null
     or not exists (
       select 1 from public.user_roles
       where user_id = v_actor and role = 'super_admin'
     )
     or not private.is_current_super_admin_device_trusted() then
    raise exception 'forbidden';
  end if;

  if p_note is null or char_length(trim(p_note)) not between 5 and 500 then
    raise exception 'professional_status_note_required';
  end if;

  select s.owner_id, s.is_pro, s.status::text
    into v_owner, v_old_value, v_shop_status
  from public.shops s
  where s.id = p_shop_id
  for update;

  if not found then raise exception 'shop_not_found'; end if;
  if v_old_value = p_is_pro then raise exception 'professional_status_unchanged'; end if;

  if p_is_pro then
    if v_shop_status in ('closed', 'suspended') then
      raise exception 'shop_not_eligible';
    end if;
    if not exists (
      select 1 from public.kyc_profiles k
      where k.user_id = v_owner and k.status = 'approved'
    ) then
      raise exception 'seller_kyc_required';
    end if;
  end if;

  update public.shops
    set is_pro = p_is_pro,
        updated_at = now()
  where id = p_shop_id;

  insert into public.admin_actions(admin_id, action, target_type, target_id, reason, metadata)
  values (
    v_actor,
    case when p_is_pro then 'promote_shop_to_pro' else 'remove_shop_pro_status' end,
    'shop', p_shop_id, trim(p_note),
    jsonb_build_object('from_is_pro', v_old_value, 'to_is_pro', p_is_pro)
  );

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, description, metadata)
  values (
    v_actor, 'update'::public.audit_action, 'shop', p_shop_id,
    case when p_is_pro then 'Boutique passée au statut professionnel' else 'Statut professionnel retiré à la boutique' end,
    jsonb_build_object('from_is_pro', v_old_value, 'to_is_pro', p_is_pro, 'reason', trim(p_note))
  );
end;
$function$;

create or replace function public.admin_set_shop_professional_status(
  p_shop_id uuid,
  p_is_pro boolean,
  p_note text
)
returns void
language plpgsql
security invoker
set search_path to ''
as $function$
begin
  perform private.admin_set_shop_professional_status(p_shop_id, p_is_pro, p_note);
end;
$function$;

revoke all on function private.admin_set_shop_professional_status(uuid, boolean, text) from public, anon;
grant execute on function private.admin_set_shop_professional_status(uuid, boolean, text) to authenticated, service_role;
revoke all on function public.admin_set_shop_professional_status(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_shop_professional_status(uuid, boolean, text) to authenticated, service_role;
