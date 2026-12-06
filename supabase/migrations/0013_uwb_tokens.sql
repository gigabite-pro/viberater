-- Find My Vibe-Rater, UWB mode (Apple Nearby Interaction). Each phone posts its discovery
-- token ADDRESSED TO one person, readable only by that person and only while both are
-- checked in to the same live event (same rule as event_locations). Tokens are short-lived:
-- the app refreshes them every ~30s, reads ignore anything older than 2 minutes, and rows
-- older than 10 minutes are swept on write. A discovery token is an opaque per-session
-- handle (a new one every time the phone starts a session), not an identifier.
create table if not exists uwb_tokens (
  user_id    uuid not null references users(id) on delete cascade,
  peer_id    uuid not null references users(id) on delete cascade,
  lure_id    uuid not null references lures(id) on delete cascade,
  token      text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, peer_id)
);
