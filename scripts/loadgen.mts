// Fills a SEPARATE load-test database with a realistic Vibe-Rater at scale. Never point this
// at the demo or cloud database: it refuses unless the database name contains "load".
//
//   docker exec viberater-db psql -U postgres -c "create database viberater_load"
//   DATABASE_URL=postgres://postgres:postgres@localhost:54329/viberater_load npx tsx scripts/migrate.mts
//   LOAD_DATABASE_URL=postgres://postgres:postgres@localhost:54329/viberater_load npx tsx scripts/loadgen.mts [--users 50000] [--edges 500000]
//
// What it makes (deterministic PRNG, so every run builds the same graph):
//   - users with 48-dim vibe vectors from ~16 taste archetypes, tags, peppered-looking entity
//     hashes drawn from a 120k-item catalog with Zipf popularity (a few items everyone has, a
//     long tail almost nobody shares); ~10% have no vibe yet; ~40% have a profile photo.
//   - ~30 creators whose fan bases follow a power law (the biggest has ~40% of all users).
//   - user-user edges from a configuration model with a heavy-tailed degree distribution,
//     mostly within taste communities.
//   - 2 live events with thousands of check-ins, ~50 past events, intros in every state,
//     bumps, the append-only events log, the SMS log and synced Spotify/YouTube rows.
// Every load user's phone is +15559xxxxxxx (+1555 numbers are never texted) and their device
// secret is `load-secret-<username>` so scripts/bench.mts can act as anyone.
import { createHash, randomUUID } from "node:crypto";
import postgres from "postgres";
import { INTEREST_SLUGS, dataConfidence, picksToVector, toPgVector, type InterestPick } from "@viberater/shared";

const arg = (name: string, def: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : def;
};
const N_USERS = arg("users", 50_000);
const N_EDGES = arg("edges", 500_000);
const N_ITEMS = 120_000;
const N_CREATORS = 30;

const url = process.env.LOAD_DATABASE_URL ?? "postgres://postgres:postgres@localhost:54329/viberater_load";
if (!/load/i.test(new URL(url).pathname)) {
  console.error("Refusing: LOAD_DATABASE_URL must name a database containing 'load' (never the demo DB).");
  process.exit(1);
}
const sql = postgres(url, { prepare: false, max: 4, onnotice: () => {} });

// ------------------------------------------------------------------ PRNG + samplers
let state = 5_000_2026;
const rand = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
function shuffle<T>(xs: T[]) {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [xs[i], xs[j]] = [xs[j], xs[i]];
  }
  return xs;
}
/** Zipf(s) sampler over ranks 0..n-1 (precomputed CDF + binary search). */
function zipf(n: number, s: number) {
  const cdf = new Float64Array(n);
  let acc = 0;
  for (let i = 0; i < n; i++) cdf[i] = acc += 1 / Math.pow(i + 1, s);
  for (let i = 0; i < n; i++) cdf[i] /= acc;
  return () => {
    const u = rand();
    let lo = 0, hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < u) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
}
const daysAgo = (maxDays: number) => new Date(Date.now() - rand() * maxDays * 86_400_000);
const isos = (ds: Date[]) => ds.map((d) => d.toISOString());
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

// ------------------------------------------------------------------ taste model
const N_ARCH = 16;
const archetypes = Array.from({ length: N_ARCH }, () => {
  const slugs = shuffle([...INTEREST_SLUGS]).slice(0, int(6, 9));
  return slugs.map((slug, i) => ({ slug, weight: (i < 2 ? 3 : i < 5 ? 2 : 1) as InterestPick["weight"] }));
});
const archOf = zipf(N_ARCH, 0.6);
const itemGlobal = zipf(N_ITEMS, 1.05);
const SLICE = Math.floor(N_ITEMS / N_ARCH);
const itemLocal = zipf(SLICE, 0.9);
const itemHash = Array.from({ length: N_ITEMS }, (_, i) => sha(`load-item|${i}`));

const FIRST = ["emma", "chris", "luke", "liam", "olivia", "noah", "ava", "ethan", "mia", "lucas", "zoe", "aiden", "sofia",
  "jack", "amelia", "leo", "chloe", "owen", "grace", "ryan", "hannah", "nathan", "lily", "adam", "maya", "omar", "priya",
  "arjun", "fatima", "wei", "jin", "kenji", "yuki", "ana", "diego", "lucia", "mateo", "isabel", "kwame", "amara", "tunde",
  "zara", "ali", "sara", "daniel", "jessica", "marcus", "sofia", "mike", "emily", "alex", "jordan", "amy", "ben", "megan",
  "matt", "lauren", "tyler", "anna", "josh", "rachel", "nick", "jenna", "ashley", "sam", "ella", "jake", "david", "kate"];
const LAST = ["Smith", "Chen", "Patel", "Nguyen", "Kim", "Singh", "Brown", "Wilson", "Garcia", "Lee", "Martin", "Tremblay",
  "Roy", "Khan", "Ali", "Wong", "Park", "Davis", "Clark", "Lewis", "Okafor", "Mensah", "Silva", "Rossi"];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const TINY = "data:image/jpeg;base64," + Buffer.from(sha("tiny").repeat(8)).toString("base64").slice(0, 420);

// ------------------------------------------------------------------ users
interface U {
  id: string; username: string; name: string; phone: string; arch: number; isCreator: boolean;
  creatorId: string | null; tags: string[]; hashes: string[]; vibe: string | null; confidence: number;
  avatar: boolean; createdAt: Date;
}
console.log(`target ${new URL(url).host}${new URL(url).pathname}: ${N_USERS} users, ~${N_EDGES} edges`);
const t0 = Date.now();
const usedNames = new Map<string, number>();
const users: U[] = [];
for (let i = 0; i < N_USERS; i++) {
  const isCreator = i < N_CREATORS;
  const first = isCreator ? `${pick(FIRST)}creates` : FIRST[i < FIRST.length + N_CREATORS ? i - N_CREATORS : int(0, FIRST.length - 1)];
  const n = (usedNames.get(first) ?? 0) + 1;
  usedNames.set(first, n);
  const username = n === 1 ? first : `${first}${n}`;
  const arch = archOf();
  const noVibe = !isCreator && rand() < 0.1;
  let picks: InterestPick[] = [];
  let hashes: string[] = [];
  if (!noVibe) {
    picks = archetypes[arch].filter(() => rand() < 0.8);
    if (rand() < 0.35) picks.push(...archetypes[archOf()].filter(() => rand() < 0.4).map((p) => ({ ...p, weight: 1 as const })));
    for (let k = int(0, 3); k > 0; k--) picks.push({ slug: pick(INTEREST_SLUGS), weight: int(1, 2) as 1 | 2 });
    const best = new Map<string, InterestPick["weight"]>();
    for (const p of picks) best.set(p.slug, Math.max(best.get(p.slug) ?? 0, p.weight) as InterestPick["weight"]);
    picks = [...best].map(([slug, weight]) => ({ slug, weight }));
    const nItems = Math.min(80, Math.max(0, Math.round(Math.exp(2.7 + 0.8 * gauss()))));
    const set = new Set<number>();
    for (let k = 0; k < nItems * 2 && set.size < nItems; k++) {
      set.add(rand() < 0.6 ? arch * SLICE + itemLocal() : itemGlobal());
    }
    hashes = [...set].map((x) => itemHash[x]);
  }
  users.push({
    id: randomUUID(),
    username,
    name: `${cap(first.replace(/creates$/, ""))} ${pick(LAST)}`,
    phone: `+15559${String(i).padStart(7, "0")}`,
    arch,
    isCreator,
    creatorId: null,
    tags: picks.filter((p) => p.weight >= 2).map((p) => p.slug),
    hashes,
    vibe: picks.length ? toPgVector(picksToVector(picks)) : null,
    confidence: picks.length ? dataConfidence(picks.length) : 0,
    avatar: rand() < 0.4,
    createdAt: daysAgo(60),
  });
}

// ------------------------------------------------------------------ edges
const edgeKey = new Set<number>();
const edges: { a: number; b: number; source: string; at: Date }[] = [];
const addEdge = (a: number, b: number, source: string) => {
  if (a === b) return false;
  const k = Math.min(a, b) * 1_000_000 + Math.max(a, b);
  if (edgeKey.has(k)) return false;
  edgeKey.add(k);
  edges.push({ a, b, source, at: daysAgo(45) });
  return true;
};

// Creators: power-law fan bases. Fans join through the creator (creator_id + 'stan' edge).
const fanBase = Array.from({ length: N_CREATORS }, (_, c) => Math.max(40, Math.round((0.4 * N_USERS) / Math.pow(c + 1, 1.15))));
const fansOf: number[][] = fanBase.map(() => []);
for (let c = 0; c < N_CREATORS; c++) {
  const want = fanBase[c];
  const seen = new Set<number>();
  while (seen.size < want) {
    const u = int(N_CREATORS, N_USERS - 1);
    if (seen.has(u)) continue;
    seen.add(u);
    users[u].creatorId ??= users[c].id;
    if (rand() < 0.9) addEdge(u, c, "stan");
  }
  fansOf[c] = [...seen];
}
const fanEdges = edges.length;

// People: configuration model, heavy-tailed degrees (Pareto alpha 1.6, min 2), 75% in-community.
const regular = users.length - N_CREATORS;
const rawDeg = Array.from({ length: regular }, () => Math.min(1500, Math.floor(2 * Math.pow(1 - rand(), -1 / 1.6))));
const scale = (2 * (N_EDGES - fanEdges)) / rawDeg.reduce((a, b) => a + b, 0);
const community: number[][] = Array.from({ length: N_ARCH }, () => []);
const globalPool: number[] = [];
rawDeg.forEach((d, j) => {
  const u = j + N_CREATORS;
  const deg = Math.max(1, Math.round(d * scale * 1.04));
  for (let k = 0; k < deg; k++) (rand() < 0.75 ? community[users[u].arch] : globalPool).push(u);
});
const SOURCES = ["bump", "bump", "bump", "qr", "calendar", "contact", "seed"];
for (const pool of [...community, globalPool]) {
  shuffle(pool);
  for (let k = 0; k + 1 < pool.length; k += 2) addEdge(pool[k], pool[k + 1], pick(SOURCES));
}
console.log(`  graph: ${edges.length} edges (${fanEdges} creator-fan), ${((Date.now() - t0) / 1000).toFixed(1)}s`);

// ------------------------------------------------------------------ write
const batches = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
const pgArr = (xs: string[]) => `{${xs.map((x) => `"${x.replace(/"/g, '\\"')}"`).join(",")}}`;

await sql`truncate users, centroid, lures, checkins, edges, bumps, intros, sms_log, events, synced_items, lure_nudges,
          bump_standins, perk_claims, event_locations, beacons, uwb_tokens restart identity cascade`;
await sql`insert into centroid (id, c) values (1, array_fill(0::real, array[48])::vector) on conflict (id) do nothing`;

for (const b of batches(users, 5000)) {
  await sql`
    insert into users (id, username, name, phone, device_secret_hash, discoverable, is_creator, creator_id, tags,
                       entity_hashes, vibe, confidence, created_at, updated_at, onboarded, avatar_key, avatar_v, avatar_tiny)
    select id, username, name, phone, secret, disc, creator, creator_id, tags::text[], hashes::text[], vibe::vector,
           conf, at, at, true, akey, av, tiny
      from unnest(${b.map((u) => u.id)}::uuid[], ${b.map((u) => u.username)}::text[], ${b.map((u) => u.name)}::text[],
                  ${b.map((u) => u.phone)}::text[], ${b.map((u) => sha(`load-secret-${u.username}`))}::text[],
                  ${b.map(() => (rand() < 0.95 ? "t" : "f"))}::text[]::bool[], ${b.map((u) => (u.isCreator ? "t" : "f"))}::text[]::bool[],
                  ${b.map(() => null)}::uuid[], ${b.map((u) => pgArr(u.tags))}::text[], ${b.map((u) => pgArr(u.hashes))}::text[],
                  ${b.map((u) => u.vibe)}::text[], ${b.map((u) => u.confidence)}::real[], ${isos(b.map((u) => u.createdAt))}::text[]::timestamptz[],
                  ${b.map((u) => (u.avatar ? `load/${u.id}.jpg` : null))}::text[], ${b.map((u) => (u.avatar ? 1 : 0))}::int[],
                  ${b.map((u) => (u.avatar ? TINY : null))}::text[])
        as t(id, username, name, phone, secret, disc, creator, creator_id, tags, hashes, vibe, conf, at, akey, av, tiny)`;
}
// creator_id in a second pass (FK to users that now exist).
const withCreator = users.filter((u) => u.creatorId);
for (const b of batches(withCreator, 10000)) {
  await sql`update users u set creator_id = t.c from unnest(${b.map((u) => u.id)}::uuid[], ${b.map((u) => u.creatorId)}::uuid[]) as t(id, c)
             where u.id = t.id`;
}
console.log(`  users written, ${((Date.now() - t0) / 1000).toFixed(1)}s`);

const photoEdges: number[] = [];
for (const b of batches(edges, 20000)) {
  await sql`
    insert into edges (a, b, source, created_at, photo_v, photo_at)
    select * from unnest(${b.map((e) => users[e.a].id)}::uuid[], ${b.map((e) => users[e.b].id)}::uuid[],
                         ${b.map((e) => e.source)}::text[], ${isos(b.map((e) => e.at))}::text[]::timestamptz[],
                         ${b.map((e) => (e.source === "bump" && rand() < 0.08 ? 1 : 0))}::int[],
                         ${isos(b.map((e) => e.at))}::text[]::timestamptz[])`;
}
void photoEdges;
console.log(`  edges written, ${((Date.now() - t0) / 1000).toFixed(1)}s`);

// ------------------------------------------------------------------ events (lures) + check-ins
const lures: { id: string; creator: number; live: boolean; title: string }[] = [];
lures.push({ id: randomUUID(), creator: 0, live: true, title: "Load Night (big)" });
lures.push({ id: randomUUID(), creator: 1, live: true, title: "Load Night (medium)" });
for (let k = 0; k < 50; k++) lures.push({ id: randomUUID(), creator: int(0, N_CREATORS - 1), live: false, title: `Past meetup ${k}` });
await sql`
  insert into lures (id, creator_id, title, place, starts_at, ends_at, perk_title, created_at)
  select * from unnest(${lures.map((l) => l.id)}::uuid[], ${lures.map((l) => users[l.creator].id)}::uuid[],
                       ${lures.map((l) => l.title)}::text[], ${lures.map(() => "Somewhere in Toronto")}::text[],
                       ${isos(lures.map((l) => (l.live ? new Date(Date.now() - 3600_000) : daysAgo(30))))}::text[]::timestamptz[],
                       ${isos(lures.map((l) => (l.live ? new Date(Date.now() + 30 * 86_400_000) : new Date(Date.now() - 86_400_000 * 0.5 - rand() * 86_400_000))))}::text[]::timestamptz[],
                       ${lures.map((l) => (l.live ? "20% off the Vibe Pass Pro" : null))}::text[],
                       ${isos(lures.map(() => daysAgo(30)))}::text[]::timestamptz[])`;
const checkins: { u: number; l: string }[] = [];
const checkinSizes = [5000, 2000];
lures.forEach((l, idx) => {
  const want = idx < 2 ? checkinSizes[idx] : int(20, 300);
  const pool = shuffle([...fansOf[l.creator]]).slice(0, want);
  for (const u of pool) checkins.push({ u, l: l.id });
});
for (const b of batches(checkins, 20000)) {
  await sql`insert into checkins (user_id, lure_id, at)
            select * from unnest(${b.map((c) => users[c.u].id)}::uuid[], ${b.map((c) => c.l)}::uuid[], ${isos(b.map(() => daysAgo(1)))}::text[]::timestamptz[])
            on conflict do nothing`;
}
console.log(`  ${lures.length} events, ${checkins.length} check-ins`);

// ------------------------------------------------------------------ intros (bridge = a real friend, target = their friend)
const adj: number[][] = Array.from({ length: N_USERS }, () => []);
for (const e of edges) {
  adj[e.a].push(e.b);
  adj[e.b].push(e.a);
}
const intros: { r: number; b: number; t: number; state: string; code: number; score: number; at: Date }[] = [];
const openKey = new Set<string>();
for (let k = 0; k < 60_000; k++) {
  const r = int(N_CREATORS, N_USERS - 1);
  if (!adj[r].length) continue;
  const b = pick(adj[r]);
  if (!adj[b].length) continue;
  const t = pick(adj[b]);
  if (t === r) continue;
  const x = rand();
  const st = x < 0.7 ? "INTRO_SENT" : x < 0.85 ? "DECLINED" : x < 0.95 ? "PENDING_BRIDGE" : "APPROVED";
  if (st === "PENDING_BRIDGE" || st === "APPROVED") {
    const key = `${r}|${t}`;
    if (openKey.has(key)) continue;
    openKey.add(key);
  }
  intros.push({ r, b, t, state: st, code: int(1, 9), score: int(30, 95), at: daysAgo(30) });
}
for (const b of batches(intros, 20000)) {
  await sql`
    insert into intros (code, requester, bridge, target, state, opener, score, created_at, updated_at)
    select c, r, b, t, s, 'Ana, meet Aisha. You both love the same niche thing.', sc, at, at
      from unnest(${b.map((i) => i.code)}::int[], ${b.map((i) => users[i.r].id)}::uuid[], ${b.map((i) => users[i.b].id)}::uuid[],
                  ${b.map((i) => users[i.t].id)}::uuid[], ${b.map((i) => i.state)}::text[], ${b.map((i) => i.score)}::int[],
                  ${isos(b.map((i) => i.at))}::text[]::timestamptz[]) as x(c, r, b, t, s, sc, at)`;
}
console.log(`  ${intros.length} intros`);

// ------------------------------------------------------------------ bumps (paired rows), events log, sms log, synced items
let bumpId = 0;
const bumpRows: { id: number; u: string; ts: Date; scope: string; pw: string | null; pb: number | null }[] = [];
for (let k = 0; k < 200_000; k++) {
  const e = edges[int(0, edges.length - 1)];
  const ts = daysAgo(30);
  const scope = rand() < 0.5 ? "global" : pick(lures).id;
  const a = ++bumpId, b = ++bumpId;
  bumpRows.push({ id: a, u: users[e.a].id, ts, scope, pw: users[e.b].id, pb: b });
  bumpRows.push({ id: b, u: users[e.b].id, ts: new Date(ts.getTime() + int(20, 900)), scope, pw: users[e.a].id, pb: a });
  if (rand() < 0.15) bumpRows.push({ id: ++bumpId, u: users[e.a].id, ts: daysAgo(30), scope, pw: null, pb: null }); // missed bump
}
// paired_bump is a FK to bumps: insert without it, then link.
for (const b of batches(bumpRows, 25000)) {
  await sql`insert into bumps (id, user_id, server_ts, scope, g_force, paired_with)
            select i, u, ts, s, 2.8, pw from unnest(${b.map((x) => x.id)}::bigint[], ${b.map((x) => x.u)}::uuid[],
                   ${isos(b.map((x) => x.ts))}::text[]::timestamptz[], ${b.map((x) => x.scope)}::text[], ${b.map((x) => x.pw)}::uuid[]) as t(i, u, ts, s, pw)`;
}
for (const b of batches(bumpRows.filter((x) => x.pb), 50000)) {
  await sql`update bumps set paired_bump = t.pb from unnest(${b.map((x) => x.id)}::bigint[], ${b.map((x) => x.pb)}::bigint[]) as t(id, pb)
             where bumps.id = t.id`;
}
await sql`select setval('bumps_id_seq', ${bumpId + 1})`;
console.log(`  ${bumpRows.length} bumps`);

const KINDS = ["edge", "edge", "edge", "sms", "sms", "profile", "user_joined", "checkin", "intro_requested", "unblur"];
const N_EVENTS = 600_000;
for (let off = 0; off < N_EVENTS; off += 50_000) {
  const n = Math.min(50_000, N_EVENTS - off);
  const rows = Array.from({ length: n }, () => {
    const kind = pick(KINDS);
    const u = users[int(0, N_USERS - 1)];
    return {
      kind,
      payload: JSON.stringify(kind === "sms" ? { to: "•••1234", body: "Vibe-Rater: someone wants an intro. Reply YES 3", channel: "simulated" }
        : { userId: u.id, name: u.name.split(" ")[0], a: u.id, aName: u.name.split(" ")[0], b: users[int(0, N_USERS - 1)].id, source: "bump" }),
    };
  });
  await sql`insert into events (kind, payload, created_at)
            select k, p::jsonb, now() - (random() * interval '30 days')
              from unnest(${rows.map((r) => r.kind)}::text[], ${rows.map((r) => r.payload)}::text[]) as t(k, p)`;
}
// The log is append-only: ids grow with time. Re-number so id order == time order isn't needed by any query.
const N_SMS = 200_000;
for (let off = 0; off < N_SMS; off += 50_000) {
  const n = Math.min(50_000, N_SMS - off);
  await sql`insert into sms_log (direction, phone, body, simulated, created_at)
            select case when random() < 0.8 then 'out' else 'in' end, '+15559' || lpad((random() * ${N_USERS})::int::text, 7, '0'),
                   'Vibe-Rater: Reply YES 4 to intro them, or NO 4 to pass.', true, now() - random() * interval '30 days'
              from generate_series(1, ${n})`;
}
console.log(`  ${N_EVENTS} events-log rows, ${N_SMS} sms rows`);

const syncUsers = users.filter((u) => !u.isCreator && rand() < 0.1);
const synced: { u: string; p: string; k: string; id: string; name: string; rank: number }[] = [];
for (const u of syncUsers) {
  for (let r = 0; r < 30; r++) synced.push({ u: u.id, p: "spotify", k: "artist", id: `a${itemGlobal()}`, name: `Artist ${r}`, rank: r });
  for (let r = 0; r < 15; r++) synced.push({ u: u.id, p: "youtube", k: "channel", id: `c${itemGlobal()}`, name: `Channel ${r}`, rank: r });
}
for (const b of batches(synced, 25000)) {
  await sql`insert into synced_items (user_id, provider, kind, ext_id, name, rank)
            select * from unnest(${b.map((s) => s.u)}::uuid[], ${b.map((s) => s.p)}::text[], ${b.map((s) => s.k)}::text[],
                                 ${b.map((s) => s.id)}::text[], ${b.map((s) => s.name)}::text[], ${b.map((s) => s.rank)}::int[])
            on conflict do nothing`;
}
console.log(`  ${synced.length} synced items`);

await sql`select refresh_centroid()`;
await sql.unsafe("vacuum analyze");
const [counts] = await sql`
  select (select count(*) from users) users, (select count(*) from users where vibe is not null) with_vibe,
         (select count(*) from edges) edges, (select count(*) from checkins) checkins, (select count(*) from intros) intros,
         (select count(*) from bumps) bumps, (select count(*) from events) events,
         (select max(n) from (select count(*) n from (select a u from edges union all select b from edges) x group by u) y) max_degree,
         (select percentile_cont(0.5) within group (order by n) from (select count(*) n from (select a u from edges union all select b from edges) x group by u) y) median_degree`;
console.log("done in", ((Date.now() - t0) / 1000).toFixed(1) + "s", counts);
await sql.end();
