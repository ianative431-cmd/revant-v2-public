-- Explicit seller requests, automatic eligibility checks and auditable manual review.
-- The blue certification is free and independent from the paid professional/Premium offer.

create or replace function private.submit_shop_certification_request()
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_owner uuid := auth.uid();
  v_shop public.shops%rowtype;
  v_phone_verified boolean := false;
  v_has_active_product boolean := false;
  v_auto_eligible boolean := false;
  v_existing_status public.certification_status;
begin
  if v_owner is null then raise exception 'forbidden'; end if;

  select s.* into v_shop
  from public.shops s
  where s.owner_id = v_owner
  order by s.created_at desc
  limit 1
  for update;

  if not found then raise exception 'shop_not_found'; end if;
  if v_shop.status <> 'active' then raise exception 'shop_not_active'; end if;

  if not exists (
    select 1 from public.kyc_profiles k
    where k.user_id = v_owner and k.status = 'approved'
  ) then raise exception 'seller_kyc_required'; end if;

  select c.status into v_existing_status
  from public.certifications c
  where c.shop_id = v_shop.id and c.type = 'shop'::public.certification_type
  for update;

  if v_existing_status = 'pending' then raise exception 'certification_already_pending'; end if;
  if v_existing_status = 'approved' then raise exception 'certification_already_certified'; end if;

  select coalesce(p.phone_verified_at is not null, false)
    into v_phone_verified
  from public.profiles p
  where p.id = v_owner;

  select exists (
    select 1 from public.products p
    where p.shop_id = v_shop.id and p.status = 'active'
  ) into v_has_active_product;

  v_auto_eligible :=
    v_phone_verified
    and nullif(trim(coalesce(v_shop.name, '')), '') is not null
    and nullif(trim(coalesce(v_shop.description, '')), '') is not null
    and nullif(trim(coalesce(v_shop.logo_url, '')), '') is not null
    and nullif(trim(coalesce(v_shop.city, '')), '') is not null
    and nullif(trim(coalesce(v_shop.phone, '')), '') is not null
    and nullif(trim(coalesce(v_shop.country_code, '')), '') is not null
    and v_has_active_product;

  insert into public.certifications (
    shop_id, type, status, badge_label, badge_color, reviewed_by, reviewed_at
  )
  values (
    v_shop.id,
    'shop'::public.certification_type,
    case when v_auto_eligible then 'approved'::public.certification_status else 'pending'::public.certification_status end,
    case when v_auto_eligible then 'Boutique certifiée' else null end,
    case when v_auto_eligible then '#2563EB' else null end,
    null,
    case when v_auto_eligible then now() else null end
  )
  on conflict (shop_id, type) do update
    set status = excluded.status,
        badge_label = excluded.badge_label,
        badge_color = excluded.badge_color,
        reviewed_by = null,
        reviewed_at = excluded.reviewed_at;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, description, metadata)
  values (
    v_owner, 'create'::public.audit_action, 'shop', v_shop.id,
    'Demande de certification bleue déposée par le vendeur',
    jsonb_build_object('decision_mode', case when v_auto_eligible then 'automatic' else 'manual_review' end)
  );

  if v_auto_eligible then
    insert into public.audit_logs(actor_id, action, entity_type, entity_id, description, metadata)
    values (
      v_owner, 'approve'::public.audit_action, 'shop', v_shop.id,
      'Certification bleue accordée automatiquement après contrôles de conformité',
      jsonb_build_object(
        'decision_mode', 'automatic',
        'checks', jsonb_build_object(
          'seller_kyc_approved', true,
          'phone_verified', v_phone_verified,
          'shop_active', true,
          'shop_profile_complete', true,
          'active_product_exists', v_has_active_product
        )
      )
    );
    return 'auto_approved';
  end if;

  return 'pending';
end;
$function$;

create or replace function public.submit_shop_certification_request()
returns text
language sql
security invoker
set search_path to ''
as $function$
  select private.submit_shop_certification_request();
$function$;

revoke all on function private.submit_shop_certification_request() from public, anon;
grant execute on function private.submit_shop_certification_request() to authenticated;
revoke all on function public.submit_shop_certification_request() from public, anon;
grant execute on function public.submit_shop_certification_request() to authenticated;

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
  v_current_status public.certification_status;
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

  if p_action is null or p_action not in ('approve', 'reject', 'revoke') then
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

  select c.status into v_current_status
  from public.certifications c
  where c.shop_id = p_shop_id and c.type = 'shop'::public.certification_type
  for update;

  if p_action in ('approve', 'reject') then
    if v_current_status is distinct from 'pending'::public.certification_status then
      raise exception 'certification_request_not_found';
    end if;

    if p_action = 'approve' then
      if v_shop_status <> 'active' then raise exception 'shop_not_active'; end if;
      if not exists (
        select 1 from public.kyc_profiles k
        where k.user_id = v_owner and k.status = 'approved'
      ) then raise exception 'seller_kyc_required'; end if;

      update public.certifications
        set status = 'approved'::public.certification_status,
            badge_label = 'Boutique certifiée',
            badge_color = '#2563EB',
            reviewed_by = v_actor,
            reviewed_at = now()
      where shop_id = p_shop_id and type = 'shop'::public.certification_type;

      v_audit_action := 'approve'::public.audit_action;
      v_description := 'Boutique certifiée manuellement par le Super Admin';
    else
      update public.certifications
        set status = 'rejected'::public.certification_status,
            badge_label = null,
            badge_color = null,
            reviewed_by = v_actor,
            reviewed_at = now()
      where shop_id = p_shop_id and type = 'shop'::public.certification_type;

      v_audit_action := 'reject'::public.audit_action;
      v_description := 'Demande de certification refusée par le Super Admin';
    end if;
  else
    if v_current_status is distinct from 'approved'::public.certification_status then
      raise exception 'certification_not_found';
    end if;
    update public.certifications
      set status = 'revoked'::public.certification_status,
          reviewed_by = v_actor,
          reviewed_at = now()
    where shop_id = p_shop_id and type = 'shop'::public.certification_type;

    v_audit_action := 'update'::public.audit_action;
    v_description := 'Certification de boutique révoquée par le Super Admin';
  end if;

  insert into public.admin_actions(admin_id, action, target_type, target_id, reason, metadata)
  values (
    v_actor,
    case when p_action = 'approve' then 'certify_shop' when p_action = 'reject' then 'reject_shop_certification' else 'revoke_shop_certification' end,
    'shop', p_shop_id, trim(p_note),
    jsonb_build_object('certification_type', 'shop', 'decision', p_action, 'owner_id', v_owner)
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
