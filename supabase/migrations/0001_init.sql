-- Vibe-Rater schema. All writes go through Next.js API routes using the service role.
create extension if not exists vector;
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- users
create table if not exists users (
  id              uuid primary key default gen_random_uuid(),
  username        text unique not null,
  name            text not null,
  phone           text unique,
  ig              text,
  device_secret_hash text,                  -- sha256 of the device secret
  discoverable    boolean not null default true,  -- "let friends introduce me"
  is_creator      boolean not null default false,
  creator_id      uuid references users(id),       -- which creator's Vibe Pass they came from
  tags            text[] not null default '{}',    -- interest slugs (coarse, not secret)
  entity_hashes   text[] not null default '{}',    -- HMAC(pepper, client hash), ORDER MATTERS (phone decodes by index)
  vibe            vector(48),
  confidence      real not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- Population centroid for centered cosine. Exactly one row.
create table if not exists centroid (
  id  int primary key default 1 check (id = 1),
  c   vector(48) not null
);
insert into centroid (id, c)
values (1, array_fill(0::real, array[48])::vector)
on conflict (id) do nothing;

create or replace function refresh_centroid() returns void
language sql as $$
  update centroid
     set c = coalesce((select avg(vibe) from users where vibe is not null), c)
   where id = 1;
$$;

-- ---------------------------------------------------------------- lures (creator events, also the bump scope)
create table if not exists lures (
  id          uuid primary key default gen_random_uuid(),
  creator_id  uuid not null references users(id),
  title       text not null,
  lat         double precision,
  lng         double precision,
  starts_at   timestamptz not null default now(),
  ends_at     timestamptz not null default now() + interval '3 hours',
  created_at  timestamptz not null default now()
);

create table if not exists checkins (
  user_id  uuid not null references users(id),
  lure_id  uuid not null references lures(id),
  at       timestamptz not null default now(),
  primary key (user_id, lure_id)
);

-- ---------------------------------------------------------------- edges (1st degree)
create table if not exists edges (
  a           uuid not null references users(id),
  b           uuid not null references users(id),
  source      text not null check (source in ('bump','seed','stan','contact','qr')),
  created_at  timestamptz not null default now(),
  check (a <> b)
);
create unique index if not exists edges_pair_uniq on edges (least(a, b), greatest(a, b));
create index if not exists edges_a on edges (a);
create index if not exists edges_b on edges (b);

-- ---------------------------------------------------------------- bumps
create table if not exists bumps (
  id          bigserial primary key,
  user_id     uuid not null references users(id),
  server_ts   timestamptz not null default clock_timestamp(),
  lat         double precision,
  lng         double precision,
  scope       text not null default 'global',   -- lure id or event code
  g_force     real,
  paired_with uuid references users(id),
  paired_bump bigint references bumps(id)
);
create index if not exists bumps_scope_ts on bumps (scope, server_ts desc);

-- Rough distance in metres (equirectangular; fine at venue scale).
create or replace function approx_metres(lat1 float8, lng1 float8, lat2 float8, lng2 float8)
returns float8 language sql immutable as $$
  select 6371000 * sqrt(
    power(radians(lat2 - lat1), 2) +
    power(radians(lng2 - lng1) * cos(radians((lat1 + lat2) / 2)), 2)
  );
$$;

-- Atomic bump pairing on SERVER receive time. Returns this bump's id and the partner (null if none yet).
-- The first phone in gets null and polls bump_partner(); the second phone pairs both.
create or replace function pair_bump(
  p_user uuid, p_lat float8, p_lng float8, p_scope text, p_g real,
  p_window_ms int default 1500, p_radius_m float8 default 2000
) returns table (bump_id bigint, partner uuid)
language plpgsql as $$
declare
  v_id    bigint;
  v_ts    timestamptz;
  v_match record;
begin
  perform pg_advisory_xact_lock(hashtext('bump:' || p_scope));

  insert into bumps (user_id, lat, lng, scope, g_force)
  values (p_user, p_lat, p_lng, p_scope, p_g)
  returning id, server_ts into v_id, v_ts;

  select b.id, b.user_id into v_match
    from bumps b
   where b.scope = p_scope
     and b.user_id <> p_user
     and b.paired_with is null
     and b.server_ts >= v_ts - make_interval(secs => p_window_ms / 1000.0)
     and (b.lat is null or p_lat is null
          or approx_metres(b.lat, b.lng, p_lat, p_lng) <= p_radius_m)
   order by abs(extract(epoch from (v_ts - b.server_ts))) asc
   limit 1;

  if v_match.id is null then
    return query select v_id, null::uuid;
    return;
  end if;

  update bumps set paired_with = v_match.user_id, paired_bump = v_match.id where id = v_id;
  update bumps set paired_with = p_user,          paired_bump = v_id       where id = v_match.id;

  insert into edges (a, b, source) values (p_user, v_match.user_id, 'bump')
  on conflict do nothing;

  return query select v_id, v_match.user_id;
end;
$$;

create or replace function bump_partner(p_bump bigint)
returns uuid language sql stable as $$
  select paired_with from bumps where id = p_bump;
$$;

-- ---------------------------------------------------------------- intros
create table if not exists intros (
  id          uuid primary key default gen_random_uuid(),
  code        int not null,                         -- short per-bridge code: "Reply YES 7"
  requester   uuid not null references users(id),
  bridge      uuid not null references users(id),
  target      uuid not null references users(id),
  state       text not null default 'PENDING_BRIDGE'
              check (state in ('PENDING_BRIDGE','APPROVED','INTRO_SENT','DECLINED')),
  opener      text,
  score       int,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists intros_bridge_state on intros (bridge, state, created_at desc);
create unique index if not exists intros_open_uniq on intros (requester, target)
  where state in ('PENDING_BRIDGE','APPROVED');

-- Outbound/inbound SMS log (also feeds the /stage ticker in placeholder mode).
create table if not exists sms_log (
  id          bigserial primary key,
  direction   text not null check (direction in ('out','in')),
  phone       text not null,
  body        text not null,
  simulated   boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------- matching
-- 2nd-degree candidates: friends-of-friends who are discoverable, not already friends.
-- Returns one row per (bridge, target); the API picks the strongest bridge per target.
create or replace function second_degree(p_user uuid)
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
    select u.*, (select c from centroid where id = 1) as c from users u where u.id = p_user
  ),
  friends as (
    select case when e.a = p_user then e.b else e.a end as fid, e.created_at
      from edges e where e.a = p_user or e.b = p_user
  ),
  fof as (
    select f.fid as bridge, f.created_at as bridge_edge_at,
           case when e.a = f.fid then e.b else e.a end as tid
      from friends f
      join edges e on e.a = f.fid or e.b = f.fid
  )
  select t.id, t.name, br.id, br.name, fof.bridge_edge_at,
         case when me.vibe is null or t.vibe is null then 0
              else 1 - ((me.vibe - me.c) <=> (t.vibe - me.c)) end,
         t.confidence,
         array(select array_position(me.entity_hashes, h) - 1   -- 0-based for JS
                 from unnest(me.entity_hashes) h
                where h = any(t.entity_hashes)),
         array(select h from unnest(me.entity_hashes) h where h = any(t.entity_hashes)),
         array(select s from unnest(me.tags) s where s = any(t.tags))
    from fof
    join me on true
    join users t  on t.id = fof.tid
    join users br on br.id = fof.bridge
   where fof.tid <> p_user
     and t.discoverable
     and not exists (select 1 from friends f2 where f2.fid = fof.tid);
$$;

-- How many users hold each hash (for the rarity bonus).
create or replace function hash_counts(p_hashes text[])
returns table (hash text, n bigint)
language sql stable as $$
  select h, count(*) from users u, unnest(u.entity_hashes) h
   where h = any(p_hashes) group by h;
$$;
