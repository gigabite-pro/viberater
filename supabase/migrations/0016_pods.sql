-- Vibe Pods: the creator taps "Pod time!" and everyone checked in is grouped (~4) by vibe.
-- Each pod has a colour; every phone in it flashes that colour so members find each other.
create table if not exists pods (
  id         uuid primary key default gen_random_uuid(),
  lure_id    uuid not null references lures(id) on delete cascade,
  round      integer not null,
  color      text not null,
  topic      text,
  created_at timestamptz not null default now()
);
create index if not exists pods_lure_round on pods (lure_id, round desc);

create table if not exists pod_members (
  pod_id  uuid not null references pods(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  primary key (pod_id, user_id)
);
create index if not exists pod_members_user on pod_members (user_id);
