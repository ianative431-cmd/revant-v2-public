create table if not exists public.notification_vapid_keys (
  id boolean primary key default true check (id),
  public_key text not null check (public_key ~ '^[A-Za-z0-9_-]{80,100}$'),
  private_key text not null check (private_key ~ '^[A-Za-z0-9_-]{40,80}$'),
  subject text not null check (subject like 'https://%'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notification_campaigns_created_by_idx on public.notification_campaigns(created_by);
alter table public.notification_vapid_keys enable row level security;
revoke all on table public.notification_vapid_keys from anon, authenticated;
grant all on table public.notification_vapid_keys to service_role;

grant usage on schema vault to service_role;
grant select on vault.decrypted_secrets to service_role;

create or replace function public.get_notification_push_secrets()
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select coalesce(jsonb_object_agg(name, decrypted_secret), '{}'::jsonb)
  from vault.decrypted_secrets
  where name = 'revant_notification_push_secret';
$function$;

revoke all on function public.get_notification_push_secrets() from public, anon, authenticated;
grant execute on function public.get_notification_push_secrets() to service_role;
