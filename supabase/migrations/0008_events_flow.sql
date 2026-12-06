-- Creator events ("lures"): a place + radius for check-in, and nudges so each person gets
-- at most a couple of "someone here shares your vibe" texts per event.
alter table lures add column if not exists place text;
alter table lures add column if not exists radius_m integer not null default 1500;
create index if not exists lures_creator on lures (creator_id, ends_at desc);
create index if not exists checkins_lure on checkins (lure_id);

create table if not exists lure_nudges (
  lure_id  uuid not null references lures(id) on delete cascade,
  user_id  uuid not null references users(id) on delete cascade,
  other_id uuid not null references users(id) on delete cascade,
  at       timestamptz not null default now(),
  primary key (lure_id, user_id, other_id)
);
