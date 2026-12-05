-- Derive the claim deadline from the same clock that checks its upper bound.
-- Keep the original RPC available to callers from earlier deployments.
create function public.claim_super_admin_key_recovery(
  p_user_id uuid,
  p_operation_id uuid,
  p_token_digest text
) returns uuid
language sql
security invoker
set search_path = ''
as $$
  select public.begin_super_admin_key_recovery(
    p_user_id, p_operation_id, p_token_digest, now() + interval '20 minutes'
  );
$$;

revoke all on function public.claim_super_admin_key_recovery(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.claim_super_admin_key_recovery(uuid, uuid, text) to service_role;

-- Use an RPC so the digest stays in a POST body rather than a query string.
create function public.super_admin_recovery_token_consumed(p_token_digest text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.super_admin_key_recovery_claims
    where token_digest = p_token_digest and consumed_at is not null
  );
$$;

revoke all on function public.super_admin_recovery_token_consumed(text) from public, anon, authenticated;
grant execute on function public.super_admin_recovery_token_consumed(text) to service_role;
