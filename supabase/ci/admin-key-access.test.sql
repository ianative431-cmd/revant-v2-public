\set ON_ERROR_STOP on
insert into auth.users(id,email,email_confirmed_at) values
 ('00000000-0000-4000-8000-000000000001','owner@revant.test',now()),
 ('00000000-0000-4000-8000-000000000002','partner@revant.test',now());
insert into public.profiles(id,is_suspended) values
 ('00000000-0000-4000-8000-000000000001',false),('00000000-0000-4000-8000-000000000002',false);
insert into public.user_roles(user_id,role) values ('00000000-0000-4000-8000-000000000001','super_admin');
do $$ begin if has_table_privilege('authenticated','public.admin_access_identities','SELECT') then raise exception 'authenticated clients can read Admin key identities'; end if; end $$;
insert into public.super_admin_identities(user_id,first_name_normalized,last_name_normalized) values ('00000000-0000-4000-8000-000000000001','owner','super admin');
insert into public.permissions(key,description) values
 ('users.view','View users'),('users.manage','Manage users'),
 ('products.view','View products'),('products.manage','Manage products'),
 ('shops.view','View shops'),('shops.manage','Manage shops'),('catalog.manage','Manage catalog'),
 ('support.manage','Manage support'),('whatsapp.manage','Manage WhatsApp'),('marketing.manage','Manage marketing'),
 ('audit.view','View audit logs'),('kyc.manage','Manage KYC'),('settings.manage','Manage global settings'),
 ('finance.view','View finance'),('finance.manage','Manage finance'),('payouts.manage','Manage payouts')
on conflict(key) do nothing;
insert into public.role_permissions(role,permission_id)
select 'associate'::public.user_role,id from public.permissions
where key in ('users.view','users.manage','products.view','products.manage','shops.view','shops.manage','catalog.manage','support.manage','whatsapp.manage','marketing.manage','audit.view','kyc.manage','settings.manage','finance.view','finance.manage','payouts.manage')
on conflict do nothing;

-- A normal authenticated session is not sufficient to issue an Admin key.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1","trusted":"true"}',true);
do $$ begin
 begin perform public.admin_issue_member_access('00000000-0000-4000-8000-000000000002','Admin Marketing','admin marketing',repeat('a',48),repeat('b',64)); raise exception 'AAL1 key issuance unexpectedly succeeded';
 exception when others then if sqlerrm='AAL1 key issuance unexpectedly succeeded' then raise; end if; if sqlerrm<>'forbidden' then raise; end if; end;
end $$;
reset role;
commit;

-- Only the trusted, AAL2 Super Admin may issue the Admin identity.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","trusted":"true","session_id":"10000000-0000-4000-8000-000000000001"}',true);
select public.admin_issue_member_access('00000000-0000-4000-8000-000000000002','Admin Marketing','admin marketing',repeat('a',48),repeat('b',64));
reset role;
do $$ begin
 if not exists(select 1 from public.user_roles where user_id='00000000-0000-4000-8000-000000000002' and role='associate') then raise exception 'associate role was not assigned'; end if;
 if exists(select 1 from public.user_roles where user_id='00000000-0000-4000-8000-000000000002' and role in ('admin','moderator','finance_admin','support_admin','kyc_admin','catalog_admin')) then raise exception 'unexpected additional admin role'; end if;
 if not exists(select 1 from public.admin_access_identities where user_id='00000000-0000-4000-8000-000000000002' and active and username_normalized='admin marketing') then raise exception 'Admin identity was not created'; end if;
end $$;
-- Ordinary role assignment cannot bypass the generated-key workflow.
set local role authenticated;
do $$ begin
 begin perform public.admin_set_member_role('00000000-0000-4000-8000-000000000002','associate',null); raise exception 'manual associate assignment unexpectedly succeeded';
 exception when others then if sqlerrm='manual associate assignment unexpectedly succeeded' then raise; end if; if sqlerrm<>'admin_access_key_required' then raise; end if; end;
end $$;
reset role;
commit;

-- Key-bound Admin can use its assigned modules, but never payouts.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"10000000-0000-4000-8000-000000000002"}',true);
do $$ declare v_snapshot jsonb; v_keys text[]; begin
 if not public.current_user_has_permission('marketing.manage') then raise exception 'marketing permission missing'; end if;
 if not public.current_user_has_permission('users.manage') then raise exception 'user management permission missing'; end if;
 if not public.current_user_has_permission('catalog.manage') or not public.current_user_has_permission('products.manage') or not public.current_user_has_permission('shops.manage') or not public.current_user_has_permission('support.manage') or not public.current_user_has_permission('whatsapp.manage') then raise exception 'operational permission missing'; end if;
 if public.current_user_has_permission('finance.view') or public.current_user_has_permission('finance.manage') or public.current_user_has_permission('payouts.manage') then raise exception 'Admin Marketing received financial permission'; end if;
 if public.current_user_has_permission('kyc.manage') or public.current_user_has_permission('audit.view') or public.current_user_has_permission('settings.manage') then raise exception 'Admin Marketing received sensitive system permission'; end if;
 v_keys:=public.current_user_permission_keys();
 if not ('marketing.manage'=any(v_keys)) or not ('users.manage'=any(v_keys)) or not ('products.manage'=any(v_keys)) or not ('shops.manage'=any(v_keys)) or not ('catalog.manage'=any(v_keys)) or not ('support.manage'=any(v_keys)) or not ('whatsapp.manage'=any(v_keys)) then raise exception 'effective operational permission list is incomplete'; end if;
 if 'finance.view'=any(v_keys) or 'finance.manage'=any(v_keys) or 'payouts.manage'=any(v_keys) or 'kyc.manage'=any(v_keys) or 'audit.view'=any(v_keys) or 'settings.manage'=any(v_keys) then raise exception 'sensitive permission leaked into effective permission list'; end if;
 begin perform public.admin_finance_snapshot(); raise exception 'admin_finance_snapshot unexpectedly exposed financial data';
 exception when others then if sqlerrm='admin_finance_snapshot unexpectedly exposed financial data' then raise; end if; if sqlerrm<>'forbidden' then raise; end if; end;
 begin perform public.admin_update_payout('20000000-0000-4000-8000-000000000001','approve',null); raise exception 'admin_update_payout unexpectedly succeeded';
 exception when others then if sqlerrm='admin_update_payout unexpectedly succeeded' then raise; end if; if sqlerrm<>'forbidden' then raise; end if; end;
 begin perform public.admin_finalize_payout('20000000-0000-4000-8000-000000000001','approve',null,null); raise exception 'admin_finalize_payout unexpectedly succeeded';
 exception when others then if sqlerrm='admin_finalize_payout unexpectedly succeeded' then raise; end if; if sqlerrm<>'forbidden' then raise; end if; end;
end $$;
reset role;
commit;

-- The Super Admin cannot override the withdrawal lock; rotation invalidates old sessions.
insert into public.admin_access_sessions(identity_id,user_id,session_id,expires_at)
select id,user_id,'10000000-0000-4000-8000-000000000003',now()+interval '7 days' from public.admin_access_identities where user_id='00000000-0000-4000-8000-000000000002';
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","trusted":"true","session_id":"10000000-0000-4000-8000-000000000001"}',true);
do $$ begin
 begin perform public.admin_set_member_permission_override('00000000-0000-4000-8000-000000000002','payouts.manage',true,null); raise exception 'payout override unexpectedly succeeded';
 exception when others then if sqlerrm='payout override unexpectedly succeeded' then raise; end if; if sqlerrm<>'payouts_locked_for_admin_access_identity' then raise; end if; end;
 perform public.admin_issue_member_access('00000000-0000-4000-8000-000000000002','Admin Marketing','admin marketing',repeat('c',48),repeat('d',64));
end $$;
reset role;
do $$ begin
 if not exists(select 1 from public.admin_access_sessions where user_id='00000000-0000-4000-8000-000000000002' and revoked_at is not null) then raise exception 'key rotation did not revoke existing sessions'; end if;
end $$;
commit;

-- Revocation deactivates the identity, revokes sessions, removes the Admin role and overrides.
insert into public.admin_access_sessions(identity_id,user_id,session_id,expires_at)
select id,user_id,'10000000-0000-4000-8000-000000000004',now()+interval '7 days' from public.admin_access_identities where user_id='00000000-0000-4000-8000-000000000002';
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2","trusted":"true","session_id":"10000000-0000-4000-8000-000000000001"}',true);
select public.admin_revoke_member_access('00000000-0000-4000-8000-000000000002');
reset role;
commit;
do $$ begin
 if exists(select 1 from public.user_roles where user_id='00000000-0000-4000-8000-000000000002' and role='associate') then raise exception 'associate role survived revocation'; end if;
 if exists(select 1 from public.admin_access_identities where user_id='00000000-0000-4000-8000-000000000002' and active) then raise exception 'identity survived revocation'; end if;
 if not exists(select 1 from public.admin_access_sessions where user_id='00000000-0000-4000-8000-000000000002' and revoked_at is not null) then raise exception 'sessions survived revocation'; end if;
end $$;
select 'Admin key access and payout lock tests passed' as result;
