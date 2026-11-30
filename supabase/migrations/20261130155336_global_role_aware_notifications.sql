create extension if not exists pg_net;
create table if not exists public.user_notification_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 orders boolean not null default true,payments boolean not null default true,messages boolean not null default true,
 deliveries boolean not null default true,promotions boolean not null default false,security boolean not null default true,
 system boolean not null default true,payouts boolean not null default true,shop_updates boolean not null default true,
 team_tasks boolean not null default true,support boolean not null default true,kyc boolean not null default true,
 referrals boolean not null default false,web_push_enabled boolean not null default true,sound_enabled boolean not null default true,
 quiet_hours_start time,quiet_hours_end time,updated_at timestamptz not null default now()
);
alter table public.user_notification_preferences enable row level security;
revoke all on table public.user_notification_preferences from anon,authenticated;
grant all on table public.user_notification_preferences to service_role;
create table if not exists public.user_push_tokens (
 token text primary key check(token ~ '^[a-f0-9]{64}$'),
 user_id uuid not null references auth.users(id) on delete cascade,
 platform text not null check(platform='ios'),created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index if not exists user_push_tokens_user_id_idx on public.user_push_tokens(user_id);
alter table public.user_push_tokens enable row level security;
revoke all on table public.user_push_tokens from anon,authenticated;
grant all on table public.user_push_tokens to service_role;
create table if not exists public.web_push_subscriptions (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,
 endpoint text not null unique check(endpoint ~ '^https://'),p256dh text not null check(length(p256dh) between 80 and 120),
 auth text not null check(length(auth) between 16 and 64),device_label text,expiration_time timestamptz,
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),last_seen_at timestamptz not null default now()
);
create index if not exists web_push_subscriptions_user_id_idx on public.web_push_subscriptions(user_id);
alter table public.web_push_subscriptions enable row level security;
revoke all on table public.web_push_subscriptions from anon,authenticated;
grant all on table public.web_push_subscriptions to service_role;
create table if not exists public.notification_campaigns (
 id uuid primary key default gen_random_uuid(),created_by uuid not null references public.profiles(id),
 title text not null check(char_length(btrim(title)) between 3 and 90),body text not null check(char_length(btrim(body)) between 3 and 360),
 notification_type public.notification_type not null,audience text not null check(audience in('all','buyers','sellers','team')),
 image_url text,accent_color text not null default '#F46A18' check(accent_color ~ '^#[0-9A-Fa-f]{6}$'),
 action_label text check(action_label is null or char_length(action_label)<=32),
 action_url text check(action_url is null or(action_url like '/%' and action_url not like '//%')),
 status text not null default 'sending' check(status in('sending','sent','partial','failed')),
 recipient_count integer not null default 0 check(recipient_count>=0),push_sent_count integer not null default 0 check(push_sent_count>=0),
 push_failed_count integer not null default 0 check(push_failed_count>=0),created_at timestamptz not null default now(),sent_at timestamptz
);
create index if not exists notification_campaigns_created_at_idx on public.notification_campaigns(created_at desc);
alter table public.notification_campaigns enable row level security;
revoke all on table public.notification_campaigns from anon,authenticated;
grant all on table public.notification_campaigns to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('notification-media','notification-media',true,5242880,array['image/jpeg','image/png','image/webp','image/gif'])
on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp','image/gif'];
drop policy if exists "Public can view notification campaign media" on storage.objects;
create policy "Public can view notification campaign media" on storage.objects for select to anon,authenticated using(bucket_id='notification-media');
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then
  alter publication supabase_realtime add table public.notifications;
 end if;
end $$;
create or replace function private.dispatch_notification_push()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare v_url text;v_secret text;
begin
 select decrypted_secret into v_url from vault.decrypted_secrets where name='revant_notification_push_url' limit 1;
 select decrypted_secret into v_secret from vault.decrypted_secrets where name='revant_notification_push_secret' limit 1;
 if v_url is null or v_secret is null then return new; end if;
 perform net.http_post(url:=v_url,body:=jsonb_build_object('notification_id',new.id),
  headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||v_secret),timeout_milliseconds:=5000);
 return new;
exception when others then raise warning 'Revant notification push enqueue failed: %',sqlerrm;return new;
end;
$function$;
revoke all on function private.dispatch_notification_push() from public,anon,authenticated;
drop trigger if exists trg_dispatch_notification_push on public.notifications;
create trigger trg_dispatch_notification_push after insert on public.notifications for each row execute function private.dispatch_notification_push();
