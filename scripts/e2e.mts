// End-to-end P0 loop against a running web app (placeholder mode: no Twilio needed).
//   npm run dev   (in another terminal)   then   npx tsx scripts/e2e.mts [baseUrl]
// join -> profile -> connect bridge to seed users -> bump -> blurred match -> intro -> YES -> unblur
import { clientHash, entityId } from "@viberater/shared";

const BASE = process.argv[2] ?? "http://localhost:3000";
const run = Date.now().toString().slice(-5);

async function call(path: string, opts: { secret?: string; body?: unknown; method?: string } = {}) {
  const res = await fetch(BASE + path, {
    method: opts.method ?? (opts.body ? "POST" : "GET"),
    headers: { "content-type": "application/json", ...(opts.secret ? { "x-vr-secret": opts.secret } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${JSON.stringify(json)}`);
  return json;
}
const ok = (label: string, cond: boolean, extra: unknown = "") => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${label}`, extra);
  if (!cond) process.exitCode = 1;
};

const anaPhone = `+1555020${run}`;
const sarahPhone = `+1555030${run}`;
const ana = await call("/api/join", { body: { name: "Ana Demo", phone: anaPhone, ig: "ana.vibes" } });
const sarah = await call("/api/join", { body: { name: "Tom Demo", phone: sarahPhone } });
ok("join returns secrets", Boolean(ana.secret && sarah.secret));

// Ana's phone: interests via the LLM route (lookup-only without a key), then hashes items locally.
const items = ["Kaytranada", "Fred again..", "Jamie xx"].map((n) => entityId.spotifyArtist(n.toLowerCase()));
const { picks } = await call("/api/llm/interests", {
  body: { artists: [{ name: "Kaytranada", genres: ["house", "canadian electronic"] }, { name: "Jamie xx", genres: ["uk dance"] }], channels: [{ name: "Dezeen" }] },
});
const prof = await call("/api/profile", {
  secret: ana.secret,
  body: { picks: [...picks, { slug: "design-art", weight: 3 }, { slug: "coffee", weight: 2 }], entityHashes: items.map(clientHash) },
});
ok("profile receipt has 48-dim vector, no raw data", prof.receipt.vibe.length === 48 && prof.receipt.rawDataStored === false, prof.receipt.tags);
await call("/api/profile", { secret: sarah.secret, body: { picks: [{ slug: "pop", weight: 3 }, { slug: "fitness", weight: 2 }] } });

// Tom already knows a few seed people (creative scene).
for (const u of ["emma", "chris", "luke"]) await call("/api/connect", { secret: sarah.secret, body: { username: u } });

// Bump: both phones within ~100ms.
const scope = `e2e-${run}`;
const [b1, b2] = await Promise.all([
  call("/api/bump", { secret: ana.secret, body: { g: 2.6, lat: 43.6426, lng: -79.3871, scope } }),
  new Promise((r) => setTimeout(r, 120)).then(() =>
    call("/api/bump", { secret: sarah.secret, body: { g: 2.9, lat: 43.6427, lng: -79.387, scope } })),
]);
ok("bump pairs both phones", b1.paired && b2.paired && b1.partner.id === sarah.userId, { a: b1.partner?.name, b: b2.partner?.name });

const g1 = await call("/api/graph", { secret: ana.secret });
const top = g1.matches[0];
ok("2nd-degree matches via Tom, blurred", g1.matches.length > 0 && top.bridgeName === "Tom" && top.targetName === null,
  g1.matches.slice(0, 3).map((m: { score: number; sharedInterests: string[]; sharedIdx: number[] }) => [m.score, m.sharedInterests, m.sharedIdx]));

// Phone decodes sharedIdx against its own item list, writes the opener.
const decoded = top.sharedIdx.map((i: number) => ["Kaytranada", "Fred again..", "Jamie xx"][i]);
const { opener } = await call("/api/llm/opener", {
  body: { requesterName: "Ana", bridgeName: "Tom", shared: decoded.length ? decoded : top.sharedInterests },
});
const intro = await call("/api/intro", { secret: ana.secret, body: { targetId: top.targetId, opener } });
ok("intro pending bridge", intro.state === "PENDING_BRIDGE", { code: intro.code });

const dup = await fetch(BASE + "/api/intro", { method: "POST", headers: { "content-type": "application/json", "x-vr-secret": ana.secret }, body: JSON.stringify({ targetId: top.targetId }) });
ok("duplicate intro rejected", dup.status === 409);

const reply = await call("/api/dev/reply", { body: { from: sarahPhone, body: `yes ${intro.code}` } });
ok("bridge YES sends intro", reply.result === "intro_sent");

const g2 = await call("/api/graph", { secret: ana.secret });
const after = g2.matches.find((m: { targetId: string }) => m.targetId === top.targetId);
ok("match unblurred", after?.targetName && after.introState === "INTRO_SENT", after?.targetName);

const feed = await call("/api/stage/feed?after=0");
const kinds = new Set(feed.events.map((e: { kind: string }) => e.kind));
ok("stage feed has edge, intro, unblur, sms", ["edge", "intro_requested", "unblur", "sms"].every((k) => kinds.has(k)));
const sms = feed.events.filter((e: { kind: string }) => e.kind === "sms").slice(-4).map((e: { payload: { body: string } }) => e.payload.body);
console.log("\nlast simulated texts:\n- " + sms.join("\n- "));

const stage = await call("/api/stage/graph");
ok("stage graph stats", stage.stats.intros >= 1, stage.stats);
