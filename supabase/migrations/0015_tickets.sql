-- "The app is your ticket": a Stan lead gets a numbered spot at the creator's next event.
create table if not exists tickets (
  lure_id    uuid not null references lures(id) on delete cascade,
  user_id    uuid not null references users(id) on delete cascade,
  code       integer not null,
  created_at timestamptz not null default now(),
  primary key (lure_id, user_id)
);
create index if not exists tickets_user on tickets (user_id);
