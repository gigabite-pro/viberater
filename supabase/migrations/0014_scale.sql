-- Scale pass (Sat Dec 5 night), measured on a 50k-user / 500k-edge load database
-- (scripts/loadgen.mts + scripts/bench.mts; numbers in CONTEXT.md §24).
--  1. Rarity counts come from a trigger-maintained table instead of unnesting every user's
--     hashes on each call (hash_counts() was ~1.3 s per call at 50k users, twice per /api/graph).
--  2. second_degree() computes similarity once per TARGET (not per bridge/target row), uses
--     index-friendly UNION ALL joins instead of OR joins, and only builds the shared-item arrays
--     for the best p_limit candidates. Huge 1st-degree lists (creators) only bridge through
--     their most recent 1000 connections.
--  3. refresh_centroid() is throttled to once per 30 s once the table is big (the mean of 50k
--     vectors barely moves per upload); small databases (the demo) still refresh every time.
--  4. Missing indexes for fan lookups, intro state, bump photos, username suggestions.

-- ------------------------------------------------------------------ 1. hash popularity
create table if not exists entity_hash_counts (
  hash text primary key,
  n    integer not null default 0
);

create or replace function entity_hash_counts_sync() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.entity_hashes is not distinct from old.entity_hashes then
    return null;
  end if;
  -- One statement, rows in hash order, so concurrent uploads lock shared rows in the same order.
  insert into entity_hash_counts (hash, n)
  select h, sum(d)::int from (
    select distinct h, 1 as d from unnest(case when tg_op in ('INSERT', 'UPDATE') then new.entity_hashes end) h
    union all
    select distinct h, -1 from unnest(case when tg_op in ('UPDATE', 'DELETE') then old.entity_hashes end) h
  ) x
  group by h having sum(d) <> 0
  order by h
  on conflict (hash) do update set n = entity_hash_counts.n + excluded.n;
  return null;
end;
$$;

create or replace function entity_hash_counts_reset() returns trigger
language plpgsql as $$
begin
  truncate entity_hash_counts;
  return null;
end;
$$;

-- Rebuild from scratch (after bulk loads with triggers off, e.g. scripts/db-copy.mts).
create or replace function rebuild_entity_hash_counts() returns void
language sql as $$
  truncate entity_hash_counts;
  insert into entity_hash_counts (hash, n)
  select h, count(distinct u.id)::int from users u, unnest(u.entity_hashes) h group by h;
$$;

lock table users in share row exclusive mode;
drop trigger if exists users_entity_hash_counts on users;
create trigger users_entity_hash_counts
  after insert or update of entity_hashes or delete on users
  for each row execute function entity_hash_counts_sync();
drop trigger if exists users_entity_hash_counts_truncate on users;
create trigger users_entity_hash_counts_truncate
  after truncate on users
  for each statement execute function entity_hash_counts_reset();
select rebuild_entity_hash_counts();

-- Same signature and result as before (users holding each hash), now a primary-key lookup.
create or replace function hash_counts(p_hashes text[])
returns table (hash text, n bigint)
language sql stable as $$
  select c.hash, c.n::bigint from entity_hash_counts c where c.hash = any(p_hashes) and c.n > 0;
$$;

-- ------------------------------------------------------------------ 2. second degree
drop function if exists second_degree(uuid);
create or replace function second_degree(p_user uuid, p_limit int default 400)
returns table (
  target_id     uuid,
  target_name   text,
  bridge_id     uuid,
  bridge_name   text,
  bridge_edge_at timestamptz,
  similarity    float8,
  target_confidence real,
  shared_idx    int[],
  shared_hashes text[],
  shared_tags   text[]
)
language sql stable as $$
  with me as (
    select u.vibe, u.entity_hashes, u.tags, cen.c, u.vibe - cen.c as mv
      from users u, (select c from centroid where id = 1) cen
     where u.id = p_user
  ),
  friends as (
    select e.b as fid, e.created_at from edges e where e.a = p_user
    union all
    select e.a, e.created_at from edges e where e.b = p_user
  ),
  bridges as (
    select * from friends order by created_at desc limit 1000
  ),
  fof as (
    select br.fid as bridge, br.created_at as bridge_edge_at, e.b as tid from bridges br join edges e on e.a = br.fid
    union all
    select br.fid, br.created_at, e.a from bridges br join edges e on e.b = br.fid
  ),
  cand as (
    -- One row per target: similarity once, not once per (bridge, target).
    select t.id, t.name, t.confidence, t.entity_hashes, t.tags,
           case when me.vibe is null or t.vibe is null then 0
                else 1 - (me.mv <=> (t.vibe - me.c)) end as sim,
           coalesce(t.entity_hashes && me.entity_hashes, false) as has_shared
      from (select distinct tid from fof) d
      join users t on t.id = d.tid
      cross join me
     where d.tid <> p_user
       and t.discoverable
       and not exists (select 1 from friends f2 where f2.fid = d.tid)
  ),
  top as (
    -- The best candidates by similarity, nudged up when any item is shared (rarity can add
    -- up to 18 points). The API shows 25; p_limit leaves a wide margin.
    select * from cand order by sim + case when has_shared then 0.25 else 0 end desc limit p_limit
  )
  select t.id, t.name, br.id, br.name, fof.bridge_edge_at, t.sim, t.confidence,
         case when t.has_shared then array(select array_position(me.entity_hashes, h) - 1   -- 0-based for JS
                                           from unnest(me.entity_hashes) h where h = any(t.entity_hashes))
              else '{}'::int[] end,
         case when t.has_shared then array(select h from unnest(me.entity_hashes) h where h = any(t.entity_hashes))
              else '{}'::text[] end,
         array(select s from unnest(me.tags) s where s = any(t.tags))
    from top t
    join fof on fof.tid = t.id
    join users br on br.id = fof.bridge
    cross join me;
$$;

-- ------------------------------------------------------------------ 3. centroid throttle
alter table centroid add column if not exists refreshed_at timestamptz;

create or replace function refresh_centroid() returns void
language plpgsql as $$
begin
  if (select reltuples from pg_class where oid = 'users'::regclass) > 5000
     and exists (select 1 from centroid where id = 1 and refreshed_at > now() - interval '30 seconds') then
    return;
  end if;
  update centroid
     set c = coalesce((select avg(vibe) from users where vibe is not null), c), refreshed_at = now()
   where id = 1;
end;
$$;

-- ------------------------------------------------------------------ 4. indexes
create index if not exists users_creator_id on users (creator_id) where creator_id is not null;
create index if not exists users_username_pattern on users (username text_pattern_ops);
create index if not exists intros_requester on intros (requester, target, created_at desc);
create index if not exists bumps_user_ts on bumps (user_id, server_ts desc);
create index if not exists edges_photo_lure on edges (photo_lure_id) where photo_lure_id is not null;
-- /api/stage/network: the most recent connections, intros and sign-ups.
create index if not exists edges_created on edges (created_at desc);
create index if not exists intros_sent_recent on intros (updated_at desc) where state = 'INTRO_SENT';
create index if not exists users_created on users (created_at desc);

-- Fans of a creator (joined through their Stan page, or connected to them), index-friendly.
create or replace function fans_of(p_creator uuid)
returns table (id uuid)
language sql stable as $$
  select u.id from users u where u.creator_id = p_creator
  union
  select e.b from edges e where e.a = p_creator
  union
  select e.a from edges e where e.b = p_creator;
$$;
