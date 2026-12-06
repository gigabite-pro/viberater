// Tests the iMessage relay path end to end against a running server in relay mode, plus the
// real relay agent in dry run (nothing is ever sent) reading a FAKE chat.db. Fake +1555 numbers only.
//
//   server:  SMS_TRANSPORT=relay RELAY_ENQUEUE_FAKE=1 RELAY_TOKEN=… IMESSAGE_ENABLED=0
//            DATABASE_URL=<a load/test database> next start -p 3300
//   test:    RELAY_TOKEN=… DATABASE_URL=<same db> npx tsx scripts/relay-test.mts http://localhost:3300
//
// Refuses databases whose name lacks "load" or "test" (it claims and rewrites outbox rows).
// Cleans up everything it created (users, outbox rows, heartbeats, inbound guids, events, sms_log).
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { clientHash, entityId } from "@viberater/shared";

const BASE = process.argv[2] ?? "http://localhost:3300";
const TOKEN = process.env.RELAY_TOKEN ?? "";
const DB_URL = process.env.DATABASE_URL ?? "";
if (TOKEN.length < 32) throw new Error("set RELAY_TOKEN (same as the server)");
if (!/load|test/.test(new URL(DB_URL).pathname)) throw new Error("DATABASE_URL must be a load/test database");
const db = postgres(DB_URL, { prepare: false, max: 2, onnotice: () => {} });
const run = Date.now().toString().slice(-5);
const startedAt = new Date();

let fails = 0;
const ok = (label: string, cond: boolean, extra: unknown = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}`, extra);
  if (!cond) fails++;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function relay(path: string, body?: unknown, auth: string | null = `Bearer ${TOKEN}`) {
  const res = await fetch(BASE + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", ...(auth ? { authorization: auth } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json().catch(() => null)) as any };
}
async function call(path: string, opts: { secret?: string; body?: unknown } = {}) {
  const res = await fetch(BASE + path, {
    method: opts.body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(opts.secret ? { "x-vr-secret": opts.secret } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${JSON.stringify(json)}`);
  return json;
}
const row = async (id: number) =>
  (await db<{ status: string; attempts: number; error: string | null; next_in: number }[]>`
    select status, attempts, error, extract(epoch from next_attempt_at - now())::int as next_in from outbox where id = ${id}`)[0];
const queueTest = async (n = 1) =>
  (await db<{ id: string }[]>`
    insert into outbox (phone, body)
    select '+15550990' || ${run} || g, 'relay test ' || g from generate_series(1, ${n}) g returning id`).map((r) => Number(r.id));

const testPhones = [`+1555020${run}`, `+1555030${run}`];
const relayIds = [`test-a-${run}`, `test-b-${run}`, `test-agent-${run}`];
const chatDir = mkdtempSync(join(tmpdir(), "relay-test-"));
let agent: ReturnType<typeof spawn> | null = null;

try {
  const [{ n: before }] = await db<{ n: number }[]>`select count(*)::int as n from outbox where status in ('queued','sending')`;
  ok("outbox starts empty (no other relay test running)", before === 0, { pending: before });

  // ------------------------------------------------------------ auth
  ok("health: no token → 401", (await relay("/api/relay/health", undefined, null)).status === 401);
  ok("health: wrong token → 401", (await relay("/api/relay/health", undefined, `Bearer ${"0".repeat(64)}`)).status === 401);
  ok("health: token in query string ignored → 401",
    (await fetch(`${BASE}/api/relay/health?token=${TOKEN}&access_token=${TOKEN}`)).status === 401);
  ok("pull: wrong token → 401", (await relay("/api/relay/pull", { relayId: "x" }, "Bearer nope")).status === 401);
  ok("inbound: no token → 401", (await relay("/api/relay/inbound", { from: testPhones[1], body: "YES" }, null)).status === 401);
  ok("health: right token → 200", (await relay("/api/relay/health")).status === 200);
  ok("/api/dev/reply closed in relay mode → 404",
    (await fetch(BASE + "/api/dev/reply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ from: testPhones[1], body: "yes" }) })).status === 404);

  // ------------------------------------------------------------ enqueue through the real sendSms path
  const ana = await call("/api/join", { body: { name: "Ana Relaytest", phone: testPhones[0] } });
  const tom = await call("/api/join", { body: { name: "Tom Relaytest", phone: testPhones[1] } });
  const items = ["Kaytranada", "Fred again..", "Jamie xx"].map((n) => entityId.spotifyArtist(n.toLowerCase()));
  await call("/api/profile", { secret: ana.secret, body: { picks: [{ slug: "house-dance", weight: 3 }, { slug: "design-art", weight: 3 }, { slug: "coffee", weight: 2 }], entityHashes: items.map(clientHash) } });
  await call("/api/profile", { secret: tom.secret, body: { picks: [{ slug: "pop", weight: 3 }, { slug: "fitness", weight: 2 }] } });
  for (const u of ["emma", "chris", "luke"]) await call("/api/connect", { secret: tom.secret, body: { username: u } });
  const scope = `relay-${run}`;
  await Promise.all([
    call("/api/bump", { secret: ana.secret, body: { g: 2.6, lat: 43.6426, lng: -79.3871, scope } }),
    sleep(120).then(() => call("/api/bump", { secret: tom.secret, body: { g: 2.9, lat: 43.6427, lng: -79.387, scope } })),
  ]);
  const g1 = await call("/api/graph", { secret: ana.secret });
  const [m1, m2] = g1.matches.filter((m: { bridgeName: string }) => m.bridgeName === "Tom");
  ok("2nd-degree matches via Tom", Boolean(m1 && m2), g1.matches.length);
  const t0 = Date.now();
  const intro = await call("/api/intro", { secret: ana.secret, body: { targetId: m1.targetId } });
  const introMs = Date.now() - t0;
  const [vouch] = await db<{ id: string; status: string; body: string }[]>`
    select id, status, body from outbox where phone = ${testPhones[1]} order by id desc limit 1`;
  ok("intro → vouch text queued in outbox (not sent inline)", vouch?.status === "queued" && vouch.body.includes(`YES ${intro.code}`), { introMs });
  const [log] = await db<{ simulated: boolean }[]>`select simulated from sms_log where phone = ${testPhones[1]} and direction = 'out' order by id desc limit 1`;
  ok("sms_log still written (simulated=false)", log?.simulated === false);
  const vouchId = Number(vouch.id);

  // ------------------------------------------------------------ pull / lease / ack
  const pa = await relay("/api/relay/pull", { relayId: relayIds[0], max: 5, leaseSec: 30 });
  const mine = pa.json.texts.find((t: { id: number }) => t.id === vouchId);
  ok("relay A claims the vouch text with a lease", pa.status === 200 && mine?.to === testPhones[1] && mine.attempt === 1 && /^[0-9a-f-]{36}$/.test(mine.claim));
  const pb = await relay("/api/relay/pull", { relayId: relayIds[1], max: 5, leaseSec: 30 });
  ok("relay B can't claim a leased text", !pb.json.texts.some((t: { id: number }) => t.id === vouchId));
  const ackBad = await relay("/api/relay/ack", { results: [{ id: vouchId, claim: "00000000-0000-4000-8000-000000000000", ok: false, error: "x" }] });
  ok("failure ack with a wrong claim → stale_claim", ackBad.json.results[0].outcome === "stale_claim");
  const ack1 = await relay("/api/relay/ack", { results: [{ id: vouchId, claim: mine.claim, ok: true }] });
  ok("ack ok → sent", ack1.json.results[0].outcome === "sent" && (await row(vouchId)).status === "sent");
  const ack2 = await relay("/api/relay/ack", { results: [{ id: vouchId, claim: mine.claim, ok: true }] });
  ok("ack again → already_sent (idempotent)", ack2.json.results[0].outcome === "already_sent");
  // release anything else A grabbed (other queued test texts) so later steps start clean
  const others = pa.json.texts.filter((t: { id: number }) => t.id !== vouchId);
  if (others.length) await relay("/api/relay/ack", { results: others.map((t: { id: number; claim: string }) => ({ id: t.id, claim: t.claim, ok: true })) });

  // ------------------------------------------------------------ inbound reply → vouch YES flow
  const guid = `test-${run}-1`;
  const in1 = await relay("/api/relay/inbound", { from: testPhones[1], body: `yes ${intro.code}`, guid });
  ok("inbound YES via relay → intro_sent", in1.json?.result === "intro_sent", in1.json);
  const in2 = await relay("/api/relay/inbound", { from: testPhones[1], body: `yes ${intro.code}`, guid });
  ok("same guid again → duplicate (not handled twice)", in2.json?.result === "duplicate");
  const g2 = await call("/api/graph", { secret: ana.secret });
  const after = g2.matches.find((m: { targetId: string }) => m.targetId === m1.targetId);
  ok("match unblurred after relay YES", Boolean(after?.targetName) && after.introState === "INTRO_SENT", after?.targetName);
  const [{ n: introTexts }] = await db<{ n: number }[]>`
    select count(*)::int as n from outbox where created_at >= ${startedAt} and status = 'queued' and body like '%meet%'`;
  ok("intro texts to both people queued", introTexts >= 2, { introTexts });
  // clear them out of the way (as a relay would)
  for (;;) {
    const p = await relay("/api/relay/pull", { relayId: relayIds[0], max: 20, leaseSec: 30 });
    if (!p.json.texts.length) break;
    await relay("/api/relay/ack", { results: p.json.texts.map((t: { id: number; claim: string }) => ({ id: t.id, claim: t.claim, ok: true })) });
  }

  // ------------------------------------------------------------ retries, give-up, release
  const [rid, pid, lid] = await queueTest(3);
  const claimOne = async (id: number, relayId = relayIds[0], leaseSec = 30) => {
    const p = await relay("/api/relay/pull", { relayId, max: 20, leaseSec });
    const t = p.json.texts.find((x: { id: number }) => x.id === id);
    // hand back anything else so it doesn't sit leased
    const rest = p.json.texts.filter((x: { id: number }) => x.id !== id);
    if (rest.length) {
      await relay("/api/relay/ack", { results: rest.map((x: { id: number; claim: string }) => ({ id: x.id, claim: x.claim, ok: false, error: "test", release: true })) });
      await db`update outbox set next_attempt_at = now() where id in ${db(rest.map((x: { id: number }) => x.id))}`; // skip the 30 s release delay
    }
    return t as { id: number; claim: string; attempt: number } | undefined;
  };
  let t = await claimOne(rid);
  await relay("/api/relay/ack", { results: [{ id: rid, claim: t!.claim, ok: false, error: "osascript_error" }] });
  let r = await row(rid);
  ok("failed send → queued again with ~15 s backoff", r.status === "queued" && r.next_in >= 10 && r.next_in <= 16, r);
  ok("not handed out before its backoff", !(await claimOne(rid)));
  const backoffs: number[] = [r.next_in];
  for (let attempt = 2; attempt <= 5; attempt++) {
    await db`update outbox set next_attempt_at = now() where id = ${rid}`; // fast-forward the backoff
    t = await claimOne(rid);
    if (t?.attempt !== attempt) break;
    const a = await relay("/api/relay/ack", { results: [{ id: rid, claim: t.claim, ok: false, error: "osascript_error" }] });
    r = await row(rid);
    if (attempt < 5) backoffs.push(r.next_in);
    else ok("5th failure → failed (gave up)", a.json.results[0].outcome === "failed" && r.status === "failed" && r.attempts === 5, r);
  }
  ok("backoff grows 15s → 1m → 4m → 16m", backoffs.length === 4 && backoffs[1] > 50 && backoffs[2] > 200 && backoffs[3] > 900, backoffs);

  t = await claimOne(pid);
  const pr = await relay("/api/relay/ack", { results: [{ id: pid, claim: t!.claim, ok: false, error: "not_imessage", permanent: true }] });
  ok("permanent failure → failed at once", pr.json.results[0].outcome === "failed" && (await row(pid)).attempts === 1);

  t = await claimOne(lid);
  const lr = await relay("/api/relay/ack", { results: [{ id: lid, claim: t!.claim, ok: false, error: "automation_denied", release: true }] });
  r = await row(lid);
  ok("release (relay can't send) → requeued, attempt not counted", lr.json.results[0].outcome === "released" && r.status === "queued" && r.attempts === 0, r);
  await db`update outbox set status = 'sent' where id = ${lid}`;

  // ------------------------------------------------------------ lease expiry → re-delivery
  const [eid] = await queueTest(1);
  const first = await claimOne(eid, relayIds[0], 30);
  console.log("      (waiting 31 s for the lease to expire…)");
  await sleep(31_000);
  const second = await claimOne(eid, relayIds[1], 30);
  ok("expired lease → re-delivered to relay B as attempt 2", second?.attempt === 2 && second.claim !== first?.claim, { first: first?.attempt, second: second?.attempt });
  const stale = await relay("/api/relay/ack", { results: [{ id: eid, claim: first!.claim, ok: false, error: "x" }] });
  ok("relay A's late failure ack → stale_claim (doesn't undo B's lease)", stale.json.results[0].outcome === "stale_claim");
  const late = await relay("/api/relay/ack", { results: [{ id: eid, claim: first!.claim, ok: true }] });
  ok("relay A's late 'sent' ack still marks it sent (stops B double-sending later)", late.json.results[0].outcome === "sent");

  // ------------------------------------------------------------ health
  const h = await relay("/api/relay/health");
  ok("health: relay online, queue counts", h.json.ok === true && h.json.transport === "relay" && h.json.relays.some((x: { id: string }) => x.id === relayIds[0]) && typeof h.json.queue.queued === "number", h.json.queue);

  // ------------------------------------------------------------ the real agent (dry run) + fake chat.db
  const chatDb = join(chatDir, "chat.db");
  const sqlite = (q: string) => execFileSync("/usr/bin/sqlite3", [chatDb, q]);
  sqlite(`CREATE TABLE handle (ROWID INTEGER PRIMARY KEY, id TEXT);
          CREATE TABLE message (ROWID INTEGER PRIMARY KEY, guid TEXT, text TEXT, attributedBody BLOB, handle_id INTEGER, is_from_me INTEGER, date INTEGER);
          INSERT INTO handle VALUES (1, '${testPhones[1]}'), (2, '+15550991${run}');
          INSERT INTO message VALUES (1, 'old-${run}', 'history before the relay started', NULL, 1, 0, 0);`);
  const appleNs = (ms: number) => BigInt(ms - Date.UTC(2001, 0, 1)) * 1_000_000n;

  // A second intro so the agent has a vouch text to "send" and a YES to relay.
  const intro2 = await call("/api/intro", { secret: ana.secret, body: { targetId: m2.targetId } });
  const [vouch2] = await db<{ id: string }[]>`select id from outbox where phone = ${testPhones[1]} and status = 'queued' order by id desc limit 1`;
  const agentLog: string[] = [];
  agent = spawn("npx", ["tsx", "scripts/imessage-relay.mts"], {
    env: {
      ...process.env,
      RELAY_SERVER_URL: BASE, RELAY_TOKEN: TOKEN, RELAY_ID: relayIds[2], RELAY_DRY_RUN: "1",
      RELAY_POLL_MS: "500", RELAY_STATE_DIR: chatDir, IMESSAGE_CHAT_DB: chatDb,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  agent.stdout!.on("data", (d) => agentLog.push(...String(d).trim().split("\n")));
  agent.stderr!.on("data", (d) => agentLog.push(...String(d).trim().split("\n")));
  const waitFor = async (pred: () => boolean | Promise<boolean>, ms = 15_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) if (await pred()) return true;
    return false;
  };
  ok("agent starts watching chat.db from the newest row", await waitFor(() => agentLog.some((l) => l.includes("watching chat.db from row 1"))));
  ok("agent dry-run 'sends' the vouch text and acks it",
    await waitFor(async () => (await row(Number(vouch2.id))).status === "sent"));

  // typedstream body (no plain text column), like recent macOS
  const typed = (s: string) =>
    Buffer.concat([Buffer.from("040b73747265616d747970656481e803840140848484124e5341747472696275746564537472696e67008484084e534f626a656374008592848484084e53537472696e6701948401", "hex"),
      Buffer.from("2b", "hex"), Buffer.from([Buffer.byteLength(s)]), Buffer.from(s)]).toString("hex");
  const now = Date.now();
  sqlite(`INSERT INTO message VALUES
    (2, 'mine-${run}', 'sent by me', NULL, 1, 1, ${appleNs(now)}),
    (3, 'stale-${run}', 'yes 9', NULL, 1, 0, ${appleNs(now - 2 * 3600_000)}),
    (4, 'typed-${run}', NULL, X'${typed(`typedstream hello ${run}`)}', 2, 0, ${appleNs(now)}),
    (5, 'yes-${run}', 'Yes ${intro2.code}', NULL, 1, 0, ${appleNs(now)});`);
  ok("agent relays the YES → intro_sent", await waitFor(() => agentLog.some((l) => /reply row 5 → intro_sent/.test(l))), agentLog.filter((l) => l.includes("reply row")));
  const ins = await db<{ body: string }[]>`
    select body from sms_log where direction = 'in' and created_at >= ${startedAt} and phone in (${testPhones[1]}, ${`+15550991${run}`})`;
  ok("attributedBody-only message decoded", ins.some((x) => x.body === `typedstream hello ${run}`));
  ok("history, my own and 2 h-old messages skipped", !ins.some((x) => ["sent by me", "yes 9", "history before the relay started"].includes(x.body)), ins.map((x) => x.body));
  await sleep(1500); // let it pick up the queued intro texts too
  // Lost ack: the row goes back to the queue after the agent already sent it.
  await db`update outbox set status = 'queued', next_attempt_at = now() where id = ${vouch2.id}`;
  ok("re-delivered text the agent already sent → re-acked, not sent again",
    await waitFor(() => agentLog.some((l) => l.includes(`text #${vouch2.id} was already sent by this Mac`))) &&
      agentLog.filter((l) => l.includes(`[dry run] text #${vouch2.id} `)).length === 1 &&
      (await row(Number(vouch2.id))).status === "sent");
  const leaked = agentLog.filter((l) => l.includes(testPhones[1]) || l.includes("meet") || l.includes("typedstream"));
  ok("agent logs carry no numbers or message text", leaked.length === 0, leaked);

  // Server unreachable → backoff, then recovery. Point a second agent at a dead port briefly.
  const deadLog: string[] = [];
  const dead = spawn("npx", ["tsx", "scripts/imessage-relay.mts"], {
    env: { ...process.env, RELAY_SERVER_URL: "http://127.0.0.1:3399", RELAY_TOKEN: TOKEN, RELAY_ID: "dead", RELAY_DRY_RUN: "1", RELAY_INBOUND: "0", RELAY_STATE_DIR: chatDir },
    stdio: ["ignore", "pipe", "pipe"],
  });
  dead.stdout!.on("data", (d) => deadLog.push(...String(d).trim().split("\n")));
  await waitFor(() => deadLog.some((l) => l.includes("server unreachable")), 10_000);
  dead.kill("SIGTERM");
  ok("unreachable server → backoff message, no crash", deadLog.some((l) => /server unreachable .*next in \d+s/.test(l)), deadLog.slice(-1));

  console.log("\nagent log:\n  " + agentLog.join("\n  "));
} catch (err) {
  fails++;
  console.log("FAIL  test crashed:", err instanceof Error ? err.message : err);
} finally {
  agent?.kill("SIGINT");
  await sleep(500);
  // ------------------------------------------------------------ cleanup
  const users = await db<{ id: string }[]>`select id from users where phone in ${db(testPhones)}`;
  const ids = users.map((u) => u.id);
  if (ids.length) {
    await db`delete from intros where requester in ${db(ids)} or bridge in ${db(ids)} or target in ${db(ids)}`;
    await db`delete from edges where a in ${db(ids)} or b in ${db(ids)}`;
    await db`delete from bumps where user_id in ${db(ids)}`;
    await db`delete from users where id in ${db(ids)}`;
  }
  await db`delete from outbox where created_at >= ${startedAt}`;
  await db`delete from relay_heartbeats where relay_id in ${db([...relayIds, "dead"])}`;
  await db`delete from relay_inbound where received_at >= ${startedAt}`;
  await db`delete from sms_log where created_at >= ${startedAt}`;
  await db`delete from events where created_at >= ${startedAt}`;
  await db.end();
  rmSync(chatDir, { recursive: true, force: true });
  console.log(`\n${fails ? `${fails} FAILED` : "ALL PASS"} (test data cleaned up)`);
  process.exit(fails ? 1 : 0);
}
