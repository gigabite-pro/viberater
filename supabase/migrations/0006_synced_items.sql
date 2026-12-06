-- Raw synced data from Spotify / YouTube (via Composio), kept per user.
-- Decision (Sat Dec 5, ~3pm): the server now STORES synced artists, songs and
-- channels (replacing the earlier pass-through design). Each sync replaces that
-- provider's rows for the user; deleting the user deletes everything.
create table if not exists synced_items (
  user_id    uuid not null references users(id) on delete cascade,
  provider   text not null check (provider in ('spotify', 'youtube')),
  kind       text not null check (kind in ('artist', 'track', 'channel')),
  ext_id     text not null,              -- Spotify artist/track id, YouTube channel id
  name       text not null,
  rank       integer not null,           -- position in the provider's list (0 = top)
  meta       jsonb not null default '{}', -- genres (artist), artists + album (track)
  synced_at  timestamptz not null default now(),
  primary key (user_id, provider, kind, ext_id)
);
create index if not exists synced_items_kind_name on synced_items (kind, lower(name));
