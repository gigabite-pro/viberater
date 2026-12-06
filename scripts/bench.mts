// Latency benchmark for the hot API paths, against a server pointed at the LOAD database
// (scripts/load-server.sh start → http://localhost:3100). Acts as real load users: their
// device secret is `load-secret-<username>` (scripts/loadgen.mts).
//
//   npx tsx scripts/bench.mts [--base http://localhost:3100] [--out before.json] [--compare before.json]
//                             [--only graph,events] [--n 60] [--c 8] [--mixed 200] [--mixed-secs 30]
//
// Each case: a few warm-up calls, then n timed calls at concurrency c → p50/p95/p99/max (ms),
// errors and average response size. `--mixed N` adds a soak: N phones polling /api/graph
// every 3s and /api/events every 5s (what the app does), reporting latency under that load.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import postgres from "postgres";

const argv = process.argv.slice(2);
const opt = (name: string, def?: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : def;
};
const BASE = opt("base", "http://localhost:3100")!;
const DB = process.env.LOAD_DATABASE_URL ?? "postgres://postgres:postgres@localhost:54329/viberater_load";
if (!/load/i.test(new URL(DB).pathname)) throw new Error("bench only runs against a *load* database");
const N = Number(opt("n", "60"));
const C = Number(opt("c", "8"));
const ONLY = opt("only")?.split(",");
const MIXED = Number(opt("mixed", "0"));
const MIXED_SECS = Number(opt("mixed-secs", "30"));
const sql = postgres(DB, { prepare: false, max: 2, onnotice: () => {} });

const secretOf = (username: string) => `load-secret-${username}`;
const one = async <T,>(q: Promise<T[]>) => (await q)[0];

// ------------------------------------------------------------------ personas
const deg = sql`(select u, count(*)::int n from (select a u from edges union all select b from edges) x group by u)`;
const typical = await one(sql<{ id: string; username: string }[]>`
  select u.id, u.username from users u join ${deg} d on d.u = u.id
   where not u.is_creator and u.vibe is not null and d.n between 10 and 14
     and exists (select 1 from edges e join users c on c.id = e.b and c.is_creator where e.a = u.id)
   order by u.id limit 1`);
const peer = await one(sql<{ id: string; username: string }[]>`
  select u.id, u.username from users u join ${deg} d on d.u = u.id
   where not u.is_creator and u.vibe is not null and d.n between 10 and 14 and u.creator_id is null
     and not exists (select 1 from edges e join users c on c.id in (e.a, e.b) and c.is_creator where u.id in (e.a, e.b))
   order by u.id limit 1`);
const hub = await one(sql<{ id: string; username: string }[]>`
  select u.id, u.username from users u join ${deg} d on d.u = u.id where not u.is_creator order by d.n desc limit 1`);
const newbie = await one(sql<{ id: string; username: string }[]>`
  select u.id, u.username from users u join ${deg} d on d.u = u.id
   where not u.is_creator and u.vibe is not null order by d.n, u.id limit 1`);
const creator = await one(sql<{ id: string; username: string }[]>`
  select u.id, u.username from users u join ${deg} d on d.u = u.id where u.is_creator order by d.n desc limit 1`);
const bigLure = await one(sql<{ id: string }[]>`
  select l.id from lures l where l.ends_at > now() order by (select count(*) from checkins k where k.lure_id = l.id) desc limit 1`);
const eventgoer = await one(sql<{ id: string; username: string }[]>`
  select u.id, u.username from users u join checkins k on k.user_id = u.id and k.lure_id = ${bigLure.id}
   where u.vibe is not null order by u.id limit 1`);
const [{ max_event }] = await sql<{ max_event: string }[]>`select max(id) as max_event from events`;
// Pools for write benchmarks (fresh every run, so repeated runs keep working).
const notCheckedIn = await sql<{ username: string }[]>`
  select u.username from users u join users c on c.id = u.creator_id
   where u.vibe is not null and c.id = (select creator_id from lures where id = ${bigLure.id})
     and not exists (select 1 from checkins k where k.user_id = u.id and k.lure_id = ${bigLure.id})
   order by random() limit ${N + 10}`;
const anyUsers = await sql<{ username: string }[]>`
  select username from users where not is_creator and vibe is not null order by random() limit ${4 * N + 400}`;
const degrees = await sql<{ username: string; n: number }[]>`
  select u.username, d.n from users u join ${deg} d on d.u = u.id where u.username in ${sql([typical, peer, hub, newbie, creator, eventgoer].map((p) => p.username))}`;
console.log("personas:", Object.fromEntries(degrees.map((d) => [d.username, `${d.n} friends`])));

// ------------------------------------------------------------------ runner
interface Result { name: string; n: number; errors: number; p50: number; p95: number; p99: number; max: number; kb: number }
const pct = (xs: number[], p: number) => xs[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))];

async function call(path: string, opts: { user?: string; body?: unknown; method?: string } = {}) {
  const t = performance.now();
  const res = await fetch(BASE + path, {
    method: opts.method ?? (opts.body ? "POST" : "GET"),
    headers: { "content-type": "application/json", ...(opts.user ? { "x-vr-secret": secretOf(opts.user) } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  return { ms: performance.now() - t, ok: res.ok, status: res.status, bytes: text.length, text };
}

async function bench(name: string, n: number, c: number, fn: (i: number) => Promise<{ ms: number; ok: boolean; bytes: number; status?: number; text?: string }>, warm = 3): Promise<Result | null> {
  if (ONLY && !ONLY.some((o) => name.startsWith(o))) return null;
  for (let i = 0; i < warm; i++) await fn(-1 - i).catch(() => null);
  const times: number[] = [];
  let errors = 0, bytes = 0, next = 0, firstErr = "";
  await Promise.all(Array.from({ length: c }, async () => {
    while (next < n) {
      const i = next++;
      try {
        const r = await fn(i);
        times.push(r.ms);
        bytes += r.bytes;
        if (!r.ok) {
          errors++;
          firstErr ||= `${r.status} ${r.text?.slice(0, 120)}`;
        }
      } catch (e) {
        errors++;
        firstErr ||= String(e).slice(0, 120);
      }
    }
  }));
  times.sort((a, b) => a - b);
  const r: Result = {
    name, n: times.length, errors,
    p50: +pct(times, 50).toFixed(1), p95: +pct(times, 95).toFixed(1), p99: +pct(times, 99).toFixed(1), max: +times[times.length - 1].toFixed(1),
    kb: +(bytes / Math.max(1, times.length) / 1024).toFixed(1),
  };
  console.log(`${name.padEnd(34)} p50 ${String(r.p50).padStart(8)}  p95 ${String(r.p95).padStart(8)}  p99 ${String(r.p99).padStart(8)}  max ${String(r.max).padStart(8)} ms  ${String(r.kb).padStart(8)} KB  ${errors ? `ERR ${errors} ${firstErr}` : ""}`);
  return r;
}

const results: (Result | null)[] = [];
const heavyN = Math.max(10, Math.round(N / 3));
const run = async (...a: Parameters<typeof bench>) => results.push(await bench(...a));

// Reads (what the app polls)
await run("graph · typical (12 friends + creator)", N, C, () => call("/api/graph", { user: typical.username }));
await run("graph · peer (12 friends, no creator)", N, C, () => call("/api/graph", { user: peer.username }));
await run("graph · newbie (fewest friends)", N, C, () => call("/api/graph", { user: newbie.username }));
await run("graph · hub (max-degree person)", heavyN, Math.min(C, 4), () => call("/api/graph", { user: hub.username }));
await run("graph · creator (18k fans)", 6, 2, () => call("/api/graph", { user: creator.username }), 1);
await run("events · checked in (5k room)", N, C, () => call("/api/events", { user: eventgoer.username }));
await run("events · not checked in", N, C, () => call("/api/events", { user: typical.username }));
await run("me", N, C, () => call("/api/me", { user: typical.username }));
await run("stage · feed (after=last-100)", N, C, () => call(`/api/stage/feed?after=${Number(max_event) - 100}`));
await run("stage · recent", N, C, () => call("/api/stage/recent"));
await run("stage · network", 6, 2, () => call("/api/stage/network"), 1);
await run("stage · graph", 6, 2, () => call("/api/stage/graph"), 1);
await run("creator page (dashboard + DNA)", 3, 1, () => call("/creator?key=loadkey"), 0);

// Writes
let u = 0;
const nextUser = () => anyUsers[u++ % anyUsers.length].username;
await run("bump · paired (2 phones)", N, Math.max(2, C / 2), async (i) => {
  const scope = `bench-${Date.now()}-${i}`;
  const [a, b] = [nextUser(), nextUser()];
  const [r1] = await Promise.all([
    call("/api/bump", { user: a, body: { g: 2.6, scope } }),
    new Promise((r) => setTimeout(r, 30)).then(() => call("/api/bump", { user: b, body: { g: 2.9, scope } })),
  ]);
  return r1;
});
await run("profile upload", N, C, () => call("/api/profile", {
  user: nextUser(),
  body: { picks: [{ slug: "pop", weight: 3 }, { slug: "fitness", weight: 2 }, { slug: "coffee", weight: 1 }], entityHashes: [createHash("sha256").update("x").digest("hex")] },
}));
await run("checkin · 5k room", heavyN, Math.min(C, 4), (i) => call(`/api/events/${bigLure.id}/checkin`, { user: notCheckedIn[Math.max(0, i) % notCheckedIn.length].username, body: {} }), 0);
await run("join (new user)", N, C, () => call("/api/join", { body: { name: "Emma Bench", phone: `+15558${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}` } }));
await run("stan webhook (new lead)", N, C, () => call("/api/webhooks/stan?key=loadstan", { body: { name: "Liam Lead", phone: `+15557${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}` } }));
await run("intro request", heavyN, Math.min(C, 4), async () => {
  // Untimed setup: a fresh requester's best blurred match.
  for (let tries = 0; tries < 5; tries++) {
    const me = nextUser();
    const g = JSON.parse((await call("/api/graph", { user: me })).text) as { matches?: { targetId: string; introState: string | null }[] };
    const m = g.matches?.find((x) => !x.introState);
    if (m) return call("/api/intro", { user: me, body: { targetId: m.targetId } });
  }
  return { ms: 0, ok: false, bytes: 0, status: 0, text: "no match" };
}, 0);

// Soak: many phones polling like the app does.
if (MIXED > 0 && (!ONLY || ONLY.includes("mixed"))) {
  const phones = anyUsers.slice(0, MIXED).map((x) => x.username);
  const graphT: number[] = [], eventsT: number[] = [];
  let errs = 0;
  const end = Date.now() + MIXED_SECS * 1000;
  const loop = async (user: string, path: string, every: number, out: number[]) => {
    await new Promise((r) => setTimeout(r, Math.random() * every));
    while (Date.now() < end) {
      const started = Date.now();
      const r = await call(path, { user }).catch(() => null);
      if (r?.ok) out.push(r.ms);
      else errs++;
      await new Promise((res) => setTimeout(res, Math.max(0, every - (Date.now() - started))));
    }
  };
  console.log(`\nsoak: ${MIXED} phones polling graph/3s + events/5s for ${MIXED_SECS}s ...`);
  await Promise.all(phones.flatMap((p) => [loop(p, "/api/graph", 3000, graphT), loop(p, "/api/events", 5000, eventsT)]));
  for (const [name, t] of [[`soak ${MIXED} phones · graph`, graphT], [`soak ${MIXED} phones · events`, eventsT]] as const) {
    t.sort((a, b) => a - b);
    const r: Result = { name, n: t.length, errors: errs, p50: +pct(t, 50).toFixed(1), p95: +pct(t, 95).toFixed(1), p99: +pct(t, 99).toFixed(1), max: +(t[t.length - 1] ?? 0).toFixed(1), kb: 0 };
    console.log(`${name.padEnd(34)} p50 ${r.p50}  p95 ${r.p95}  p99 ${r.p99}  max ${r.max} ms  (${t.length} calls, ${(t.length / MIXED_SECS).toFixed(1)}/s, ${errs} errors)`);
    results.push(r);
  }
}

const done = results.filter((r): r is Result => r !== null);
const out = opt("out");
if (out) {
  // --merge keeps earlier results for cases this run skipped (a benchmark split over several runs).
  const prev: Result[] = argv.includes("--merge") ? (() => { try { return JSON.parse(readFileSync(out, "utf8")).results; } catch { return []; } })() : [];
  const merged = [...prev.filter((p) => !done.some((d) => d.name === p.name)), ...done];
  writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), base: BASE, n: N, c: C, results: merged }, null, 2));
}
const cmp = opt("compare");
if (cmp) {
  const before = new Map((JSON.parse(readFileSync(cmp, "utf8")).results as Result[]).map((r) => [r.name, r]));
  console.log("\n| endpoint | p50 before → after (ms) | p95 before → after (ms) | KB before → after |\n|---|---|---|---|");
  for (const r of done) {
    const b = before.get(r.name);
    console.log(`| ${r.name} | ${b ? b.p50 : "–"} → **${r.p50}** | ${b ? b.p95 : "–"} → **${r.p95}** | ${b ? b.kb : "–"} → ${r.kb} |`);
  }
}
await sql.end();
