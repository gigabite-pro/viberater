// End-to-end check against the PRODUCTION server (Vercel + Supabase), safe to run during the event:
// only fake +1555 people (never texted), and everything it creates is deleted at the end.
//   npx tsx scripts/e2e-prod.mts [baseUrl] [--find]
// Reads DEMO_KEY + CLOUD_DATABASE_URL from web/.env.local and RELAY_TOKEN from ~/.viberater-relay/relay.env.
// --find also creates a short live event (it shows on /stage for a few seconds) to test the
// one-phone Find walker. Covers: join -> profile -> bump -> blurred match -> intro -> YES (as the
// relay would post it) -> unblur, the demo-key gate, the stand-in bump, stage routes and timings.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import postgres from "postgres";
import { clientHash, entityId } from "@viberater/shared";

const args = process.argv.slice(2);
const BASE = (args.find((a) => a.startsWith("http")) ?? "https://viberater-three.vercel.app").replace(/\/$/, "");
const FIND = args.includes("--find");
const env = (file: string) =>
  Object.fromEntries(
    readFileSync(file, "utf8").split("\n").filter((l) => /^[A-Z_0-9]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
  );
const web = env("web/.env.local");
const relay = env(`${homedir()}/.viberater-relay/relay.env`);
const DEMO_KEY = web.DEMO_KEY, RELAY_TOKEN = relay.RELAY_TOKEN;
const db = postgres(web.CLOUD_DATABASE_URL.replace(":6543/", ":5432/"), { prepare: false, max: 1, onnotice: () => {} });
const run = Date.now().toString().slice(-5);

async function call(path: string, o: { secret?: string; body?: unknown; method?: string; headers?: Record<string, string>; expect?: number } = {}) {
  const t = Date.now();
  const res = await fetch(BASE + path, {
    method: o.method ?? (o.body ? "POST" : "GET"),
    headers: { "content-type": "application/json", ...(o.secret ? { "x-vr-secret": o.secret } : {}), ...o.headers },
    body: o.body ? JSON.stringify(o.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (o.expect ? res.status !== o.expect : !res.ok) throw new Error(`${path} -> ${res.status} ${JSON.stringify(json).slice(0, 200)}`);
  return Object.assign(json, { _ms: Date.now() - t, _status: res.status });
}
const ok = (label: string, cond: boolean, extra: unknown = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}`, extra);
  if (!cond) process.exitCode = 1;
};

const phones = [`+1555020${run}`, `+1555030${run}`];
const ids: string[] = [];
let lureId: string | null = null;
try {
  const ana = await call("/api/join", { body: { name: "Ana Prodtest", phone: phones[0] } });
  const tom = await call("/api/join", { body: { name: "Tom Prodtest", phone: phones[1] } });
  ids.push(ana.userId, tom.userId);
  ok("join returns secrets", Boolean(ana.secret && tom.secret));

  const items = ["Kaytranada", "Fred again..", "Jamie xx"].map((n) => entityId.spotifyArtist(n.toLowerCase()));
  const prof = await call("/api/profile", {
    secret: ana.secret,
    body: { picks: [{ slug: "design-art", weight: 3 }, { slug: "coffee", weight: 2 }, { slug: "house-dance", weight: 3 }], entityHashes: items.map(clientHash) },
  });
  ok("profile receipt, no raw data", prof.receipt.vibe.length === 48 && prof.receipt.rawDataStored === false);
  await call("/api/profile", { secret: tom.secret, body: { picks: [{ slug: "pop", weight: 3 }, { slug: "fitness", weight: 2 }] } });
  for (const u of ["emma", "chris", "luke"]) await call("/api/connect", { secret: tom.secret, body: { username: u } });

  const scope = `e2e-${run}`;
  const [b1, b2] = await Promise.all([
    call("/api/bump", { secret: ana.secret, body: { g: 2.6, lat: 43.6426, lng: -79.3871, scope } }),
    new Promise((r) => setTimeout(r, 120)).then(() => call("/api/bump", { secret: tom.secret, body: { g: 2.9, lat: 43.6427, lng: -79.387, scope } })),
  ]);
  ok("bump pairs both phones", b1.paired && b2.paired && b1.partner.id === tom.userId, `${b1._ms}ms`);

  const g1 = await call("/api/graph", { secret: ana.secret });
  const top = g1.matches[0];
  ok("graph: 2nd-degree matches via Tom, blurred", g1.matches.length > 0 && top.bridgeName === "Tom" && top.targetName === null, `${g1._ms}ms`);
  const g1b = await call("/api/graph", { secret: ana.secret });
  ok("graph warm < 1500ms", g1b._ms < 1500, `${g1b._ms}ms`);
  const ev = await call("/api/events", { secret: ana.secret });
  ok("events feed < 1500ms", ev._ms < 1500, `${ev._ms}ms`);

  const intro = await call("/api/intro", { secret: ana.secret, body: { targetId: top.targetId, opener: "You two both love Kaytranada" } });
  ok("intro pending bridge", intro.state === "PENDING_BRIDGE");
  const q = await db`select count(*)::int n from outbox where phone = any(${phones})`;
  ok("fake +1555 numbers never queued for texting", q[0].n === 0);

  const auth = { authorization: `Bearer ${RELAY_TOKEN}` };
  const yes = await call("/api/relay/inbound", { headers: auth, body: { from: phones[1], body: `yes ${intro.code}`, guid: `e2e-${run}` } });
  ok("bridge YES via relay inbound -> intro sent", yes.result === "intro_sent", yes.result);
  const again = await call("/api/relay/inbound", { headers: auth, body: { from: phones[1], body: `yes ${intro.code}`, guid: `e2e-${run}` } });
  ok("same chat.db guid not handled twice", again.result === "duplicate", again.result);
  await call("/api/relay/inbound", { body: { from: phones[1], body: "yes" }, expect: 401 });
  ok("relay inbound needs the token", true);
  await call("/api/dev/reply", { body: { from: phones[1], body: "yes" }, expect: 404 });
  ok("/api/dev/reply closed", true);

  const g2 = await call("/api/graph", { secret: ana.secret });
  const after = g2.matches.find((m: { targetId: string }) => m.targetId === top.targetId);
  ok("match unblurred", Boolean(after?.targetName) && after.introState === "INTRO_SENT", after?.targetName);

  // Demo-key gate + one-phone stand-in bump.
  await call("/api/dev/stand-in", { secret: ana.secret, body: { username: "emma" }, expect: 404 });
  await call("/api/dev/stand-in", { secret: ana.secret, body: { username: "emma" }, headers: { "x-demo-key": "wrong-key-wrong-key" }, expect: 404 });
  ok("stand-in 404 without / with wrong demo key", true);
  const arm = await call("/api/dev/stand-in", { secret: ana.secret, body: { username: "emma" }, headers: { "x-demo-key": DEMO_KEY } });
  ok("stand-in armed with demo key", arm.ok && arm.partner === "Emma");
  const solo = await call("/api/bump", { secret: ana.secret, body: { g: 2.7, lat: 43.6426, lng: -79.3871, scope: `${scope}-solo` } });
  ok("solo bump pairs with the stand-in", solo.paired && solo.partner.name.startsWith("Emma"), `${solo._ms}ms`);

  if (FIND) {
    await call("/api/me", { secret: ana.secret, method: "PATCH", body: { isCreator: true } });
    const lure = await call("/api/creator/events", { secret: ana.secret, body: { title: "Prodtest Find", hours: 0.5 } });
    lureId = lure.id ?? lure.lure?.id ?? lure.event?.id ?? null;
    if (!lureId) [{ id: lureId }] = await db<{ id: string }[]>`select id from lures where creator_id = ${ana.userId} order by created_at desc limit 1`;
    // Only fans see (and check in to) an event, not its creator: check Ana in directly.
    await db`insert into checkins (user_id, lure_id) values (${ana.userId}, ${lureId}) on conflict do nothing`;
    await call("/api/find/ping", { secret: ana.secret, body: { lat: 43.6426, lng: -79.3871, accuracy: 5 } });
    await call("/api/dev/find", { secret: ana.secret, body: { username: "emma", meters: 30, walk: true }, headers: { "x-demo-key": DEMO_KEY } });
    const [emma] = await db<{ id: string }[]>`select id from users where username = 'emma'`;
    const d = (l: { lat: number; lng: number }) => Math.hypot((l.lat - 43.6426) * 111_320, (l.lng + 79.3871) * 111_320 * Math.cos((43.6426 * Math.PI) / 180));
    const l1 = await call(`/api/find/${emma.id}`, { secret: ana.secret });
    await new Promise((r) => setTimeout(r, 3000));
    const l2 = await call(`/api/find/${emma.id}`, { secret: ana.secret });
    ok("Find walker steps closer across requests", d(l2.location) < d(l1.location), `${d(l1.location).toFixed(1)}m -> ${d(l2.location).toFixed(1)}m`);
    await db`delete from dev_walkers where user_id = ${emma.id}`;
    await db`delete from event_locations where user_id = ${emma.id} and lure_id = ${lureId}`;
    await db`delete from checkins where user_id = ${emma.id} and lure_id = ${lureId}`;
  }

  for (const p of ["/api/stage/network", "/api/stage/recent", "/api/stage/photos", "/stage", "/get"]) {
    const t = Date.now();
    const r = await fetch(BASE + p);
    ok(`${p} ${r.status}`, r.ok, `${Date.now() - t}ms`);
  }
  const photos = await call("/api/stage/photos");
  ok("projector has bump photos", (photos.photos ?? photos.items ?? photos).length > 0, (photos.photos ?? photos.items ?? photos).length);
} catch (err) {
  ok("run", false, err instanceof Error ? err.message : err);
} finally {
  // Delete everything this run created (users with no-action FKs go last).
  if (ids.length) {
    await db.begin(async (tx) => {
      const like = ids.map((i) => `%${i}%`);
      await tx`delete from events where payload::text like any(${like})`;
      if (lureId) {
        await tx`delete from events where payload::text like ${`%${lureId}%`}`;
        await tx`delete from pod_members where pod_id in (select id from pods where lure_id = ${lureId})`.catch(() => {});
        await tx`delete from pods where lure_id = ${lureId}`.catch(() => {});
        await tx`delete from checkins where lure_id = ${lureId}`;
        await tx`delete from tickets where lure_id = ${lureId}`;
        await tx`delete from lure_nudges where lure_id = ${lureId}`.catch(() => {});
        await tx`delete from event_locations where lure_id = ${lureId}`;
        await tx`delete from lures where id = ${lureId}`;
      }
      await tx`delete from intros where requester = any(${ids}) or bridge = any(${ids}) or target = any(${ids})`;
      await tx`delete from bumps where user_id = any(${ids}) or paired_with = any(${ids})`;
      await tx`delete from edges where a = any(${ids}) or b = any(${ids})`;
      await tx`delete from checkins where user_id = any(${ids})`;
      await tx`delete from sms_log where phone = any(${phones})`;
      await tx`delete from outbox where phone = any(${phones})`;
      await tx`delete from relay_inbound where guid = ${`e2e-${run}`}`.catch(() => {});
      await tx`delete from users where id = any(${ids})`;
    });
    const [left] = await db`select count(*)::int n from users where id = any(${ids})`;
    console.log(left.n === 0 ? "cleaned up" : "CLEANUP INCOMPLETE");
  }
  await db.end();
}
