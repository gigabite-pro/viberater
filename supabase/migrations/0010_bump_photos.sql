-- The 20-second bump photo lives on the connection (edge). Taking it is a bonus, never a
-- gate: it makes the connection a "warm" bridge and can unlock the event's creator perk.
alter table edges add column if not exists photo_jpeg bytea;
alter table edges add column if not exists photo_v integer not null default 0;
alter table edges add column if not exists photo_at timestamptz;
alter table edges add column if not exists photo_lure_id uuid references lures(id) on delete set null;

alter table lures add column if not exists perk_title text;
alter table lures add column if not exists perk_url text;

create table if not exists perk_claims (
  lure_id uuid not null references lures(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  at      timestamptz not null default now(),
  primary key (lure_id, user_id)
);
