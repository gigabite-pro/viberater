-- Find My Vibe-Rater (GPS + compass + "flash their screen"). Locations are shared ONLY with
-- people checked in to the same live event, kept as one row per person, and treated as
-- stale after 2 minutes. A beacon makes someone's screen flash for ~20 seconds.
create table if not exists event_locations (
  user_id    uuid primary key references users(id) on delete cascade,
  lure_id    uuid not null references lures(id) on delete cascade,
  lat        double precision not null,
  lng        double precision not null,
  accuracy_m real,
  updated_at timestamptz not null default now()
);

create table if not exists beacons (
  from_user uuid not null references users(id) on delete cascade,
  to_user   uuid not null references users(id) on delete cascade,
  until     timestamptz not null,
  primary key (from_user, to_user)
);
