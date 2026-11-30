-- Courier-specific notification preferences and a dedicated campaign audience.
alter table public.user_notification_preferences
  add column if not exists delivery_assignments boolean not null default true,
  add column if not exists delivery_pickups boolean not null default true,
  add column if not exists delivery_completed boolean not null default true,
  add column if not exists delivery_issues boolean not null default true;

alter table public.notification_campaigns
  drop constraint if exists notification_campaigns_audience_check;
alter table public.notification_campaigns
  add constraint notification_campaigns_audience_check
  check (audience = any (array['all','buyers','sellers','drivers','team']::text[]));
