-- Append-only event log. Feeds the /stage projector (polling works even if Realtime is down)
-- and is mirrored to Supabase Realtime broadcast when configured.
create table if not exists events (
  id          bigserial primary key,
  kind        text not null,       -- user_joined | edge | intro_requested | unblur | declined | sms
  payload     jsonb not null default '{}',
  created_at  timestamptz not null default now()
);

create unique index if not exists users_secret_uniq on users (device_secret_hash)
  where device_secret_hash is not null;
