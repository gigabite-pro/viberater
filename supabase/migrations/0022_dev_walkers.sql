-- One-phone Find demo: a stand-in walking toward me. Was an in-memory map, which doesn't
-- survive Vercel's many instances; now a row, stepped on each lookup from last_at.
create table if not exists dev_walkers (
  user_id  uuid primary key references users(id) on delete cascade,
  toward   uuid not null references users(id) on delete cascade,
  speed    real not null default 1.5,
  last_at  timestamptz not null default now()
);
