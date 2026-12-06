// iMessage relay agent: lets the web server run in the cloud while this Mac keeps sending and
// receiving iMessages. Outbound-only HTTPS (works behind NAT, no tunnel):
//   loop: [replies] read new inbound rows from chat.db → POST /api/relay/inbound
//         [texts]   POST /api/relay/pull (claims texts with a lease, doubles as heartbeat)
//                   → send each through Messages (AppleScript, web/lib/imessage.ts)
//                   → POST /api/relay/ack
// Run it from Terminal (Full Disk Access, for chat.db): scripts/imessage-relay.command.
//
// Env:
//   RELAY_SERVER_URL      https://<your app>          (required; http only for localhost)
//   RELAY_TOKEN           same value as on the server (required, 32+ chars)
//   RELAY_ID              name shown in /api/relay/health (default: this Mac's hostname)
//   RELAY_DRY_RUN         1 = print instead of sending (ack ok); fail / permanent / noack to
//                         test retries, give-ups and lease expiry. Never sends in dry run.
//   RELAY_INBOUND         0 = don't read chat.db (send only). Default 1.
//   RELAY_POLL_MS         idle poll interval, default 2000
//   RELAY_BATCH           texts per pull, default 5
//   RELAY_LEASE_SEC       lease per pull, default 120
//   RELAY_SEND_GAP_MS     pause between two sends, default 400
//   RELAY_INBOUND_MAX_AGE_MIN  replies older than this (e.g. after the Mac was off) are skipped, default 30
//   RELAY_STATE_DIR       default ~/.viberater-relay (chat.db position + sent ledger)
//   IMESSAGE_CHAT_DB      read another chat.db (tests)
//
// Logs never contain phone numbers or message text: only ids, counts and error codes.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { join } from "node:path";
// web/ is CommonJS (no "type": "module"), so take the named exports off the default import.
import imessage from "../web/lib/imessage.ts";

const { classifySendError, isEcho, latestRowId, readInboundSince, sendIMessage } = imessage;

const VERSION = "1";
const env = process.env;
const SERVER = (env.RELAY_SERVER_URL ?? "").replace(/\/+$/, "");
const TOKEN = env.RELAY_TOKEN ?? "";
const RELAY_ID = (env.RELAY_ID || hostname().replace(/\.local$/, "")).replace(/[^A-Za-z0-9._-]/g, "-").slice(0, 64);
const DRY = (env.RELAY_DRY_RUN ?? "").toLowerCase(); // "" | "1" | "fail" | "permanent" | "noack"
const DRY_RUN = DRY !== "" && DRY !== "0";
const INBOUND = env.RELAY_INBOUND !== "0";
const POLL_MS = Number(env.RELAY_POLL_MS) || 2000;
const BATCH = Number(env.RELAY_BATCH) || 5;
const LEASE_SEC = Number(env.RELAY_LEASE_SEC) || 120;
const SEND_GAP_MS = Number(env.RELAY_SEND_GAP_MS ?? 400);
const INBOUND_MAX_AGE_MS = (Number(env.RELAY_INBOUND_MAX_AGE_MIN) || 30) * 60_000;
const STATE_DIR = env.RELAY_STATE_DIR || join(homedir(), ".viberater-relay");

function fail(msg: string): never {
  console.error(`relay: ${msg}`);
  process.exit(2);
}
if (!SERVER) fail("set RELAY_SERVER_URL (e.g. https://viberater.vercel.app)");
if (TOKEN.length < 32) fail("set RELAY_TOKEN (32+ chars, same value as the server's)");
const serverUrl = new URL(SERVER);
const local = ["localhost", "127.0.0.1", "[::1]"].includes(serverUrl.hostname);
if (serverUrl.protocol !== "https:" && !local) fail("RELAY_SERVER_URL must be https:// (the token would travel in clear text)");

const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);

// ---------------------------------------------------------------- local state
// Per server (so a local test server and the cloud never share positions or ids):
//   lastRowId: last chat.db row handed to the server
//   sent: outbox ids this Mac already sent → a re-delivered id is re-acked, never re-sent
type ServerState = { lastRowId: number | null; sent: Record<string, number> };
const stateFile = join(STATE_DIR, `state-${createHash("sha256").update(serverUrl.origin).digest("hex").slice(0, 12)}.json`);
mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
const state: ServerState = (() => {
  try {
    return { lastRowId: null, sent: {}, ...JSON.parse(readFileSync(stateFile, "utf8")) };
  } catch {
    return { lastRowId: null, sent: {} };
  }
})();
function saveState() {
  const ids = Object.entries(state.sent).sort((a, b) => b[1] - a[1]).slice(0, 2000);
  state.sent = Object.fromEntries(ids);
  writeFileSync(`${stateFile}.tmp`, JSON.stringify(state), { mode: 0o600 });
  renameSync(`${stateFile}.tmp`, stateFile);
}

// ---------------------------------------------------------------- server calls

class ServerDown extends Error {}
class Rejected extends Error {}

async function api<T>(path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(SERVER + path, {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    throw new ServerDown(err instanceof Error ? err.name : "network");
  }
  if (res.status === 401) throw new Rejected("server rejected RELAY_TOKEN (401): check it matches the server's");
  if (res.status === 404) throw new Rejected(`${path} not found (404): is RELAY_TOKEN set on the server and the app deployed?`);
  if (res.status >= 500 || res.status === 429) throw new ServerDown(`HTTP ${res.status}`);
  const json = (await res.json().catch(() => null)) as T | null;
  if (!res.ok || json === null) throw new Rejected(`${path} -> HTTP ${res.status}`);
  return json;
}

// ---------------------------------------------------------------- inbound (chat.db → server)

const stats = { sent: 0, failed: 0, received: 0 };
let chatDb: "ok" | "error" | "off" = INBOUND ? "ok" : "off";
let lastChatDbWarn = 0;

async function relayReplies(): Promise<void> {
  if (!INBOUND) return;
  let msgs;
  try {
    if (state.lastRowId === null) {
      // First run against this server: start from the newest message, never replay history.
      state.lastRowId = await latestRowId();
      saveState();
      log(`replies: watching chat.db from row ${state.lastRowId}`);
    }
    msgs = await readInboundSince(state.lastRowId, 50);
    chatDb = "ok";
  } catch {
    chatDb = "error";
    if (Date.now() - lastChatDbWarn > 60_000) {
      lastChatDbWarn = Date.now();
      log("replies: OFF, can't read chat.db. Give Terminal Full Disk Access (System Settings > Privacy & Security), quit Terminal, run again.");
    }
    return;
  }
  for (const m of msgs) {
    const skip =
      !m.text ? "no_text" :
      isEcho(m.text) ? "echo" :
      m.at !== null && Date.now() - m.at > INBOUND_MAX_AGE_MS ? "too_old" : null;
    if (!skip) {
      // Throws ServerDown → we stop here and retry this same row next round (the server
      // dedupes on guid, so a retry after a lost response is harmless).
      const { result } = await api<{ result: string }>("/api/relay/inbound", {
        from: m.from,
        body: m.text!.slice(0, 2000),
        guid: m.guid ?? undefined,
      }).catch((err) => {
        if (err instanceof Rejected && /HTTP 400/.test(err.message)) return { result: "bad_request" };
        throw err;
      });
      stats.received++;
      log(`reply row ${m.rowId} → ${result}`);
    }
    state.lastRowId = m.rowId;
    saveState();
  }
}

// ---------------------------------------------------------------- outbound (server → Messages)

interface Text { id: number; claim: string; to: string; body: string; attempt: number }
interface Ack { id: number; claim: string; ok: boolean; error?: string; permanent?: boolean; release?: boolean }

const pendingAcks: Ack[] = [];
let pausedUntil = 0;
const sentKey = (id: number) => String(id);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function flushAcks(): Promise<void> {
  while (pendingAcks.length) {
    const batch = pendingAcks.slice(0, 50);
    const { results } = await api<{ results: { id: number; outcome: string }[] }>("/api/relay/ack", { results: batch });
    pendingAcks.splice(0, batch.length);
    for (const r of results) log(`text #${r.id} ack → ${r.outcome}`);
  }
}

async function sendOne(t: Text): Promise<Ack | null> {
  const base = { id: t.id, claim: t.claim };
  if (state.sent[sentKey(t.id)]) {
    log(`text #${t.id} was already sent by this Mac → re-ack, not sending again`);
    return { ...base, ok: true };
  }
  if (DRY_RUN) {
    const mode = DRY === "1" || DRY === "true" ? "ok" : DRY;
    log(`[dry run] text #${t.id} (attempt ${t.attempt}, ${t.body.length} chars) → ${mode}`);
    if (mode === "noack") return null;
    if (mode === "fail") return { ...base, ok: false, error: "dry_run_fail" };
    if (mode === "permanent") return { ...base, ok: false, error: "dry_run_permanent", permanent: true };
    state.sent[sentKey(t.id)] = Date.now(); // a dry-run "send" goes in the ledger too (tests the re-ack path)
    saveState();
    return { ...base, ok: true };
  }
  if (t.to.startsWith("+1555")) return { ...base, ok: false, error: "fake_number", permanent: true };
  const started = Date.now();
  try {
    await sendIMessage(t.to, t.body);
  } catch (err) {
    const f = classifySendError(err);
    log(`text #${t.id} (attempt ${t.attempt}) failed: ${f.code}`);
    if (f.relayFault) {
      pausedUntil = Date.now() + 60_000;
      log(`sending paused 60s: ${f.code === "automation_denied" ? "allow Terminal to control Messages (System Settings > Privacy & Security > Automation)" : "sign in to iMessage in Messages"}`);
      return { ...base, ok: false, error: f.code, release: true };
    }
    return { ...base, ok: false, error: f.code, permanent: f.permanent };
  }
  // Ledger first, then ack: if we die in between, the re-delivered id is re-acked, not re-sent.
  state.sent[sentKey(t.id)] = Date.now();
  saveState();
  log(`text #${t.id} sent (attempt ${t.attempt}, ${Date.now() - started} ms)`);
  return { ...base, ok: true };
}

async function relayTexts(): Promise<number> {
  await flushAcks();
  const paused = Date.now() < pausedUntil;
  const { texts } = await api<{ texts: Text[] }>("/api/relay/pull", {
    relayId: RELAY_ID,
    max: paused ? 0 : BATCH,
    leaseSec: LEASE_SEC,
    info: { version: VERSION, dryRun: DRY_RUN, inbound: INBOUND, chatDb, ...stats, startedAt },
  });
  for (const [i, t] of texts.entries()) {
    if (Date.now() < pausedUntil) {
      pendingAcks.push({ id: t.id, claim: t.claim, ok: false, error: "relay_paused", release: true });
      continue;
    }
    const ack = await sendOne(t);
    if (ack) {
      if (ack.ok) stats.sent++;
      else stats.failed++;
      pendingAcks.push(ack);
      await flushAcks(); // ack right away so the lease never runs out on a long batch
    }
    if (i < texts.length - 1 && SEND_GAP_MS > 0) await sleep(SEND_GAP_MS);
  }
  return texts.length;
}

// ---------------------------------------------------------------- main loop

const startedAt = new Date().toISOString();
let stopping = false;
for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    if (stopping) process.exit(1);
    stopping = true;
    log("stopping after this round (Ctrl+C again to force)");
  });
}

log(`relay "${RELAY_ID}" → ${serverUrl.origin}${DRY_RUN ? ` [DRY RUN: ${DRY}, nothing is sent]` : ""}${INBOUND ? "" : " [replies off]"}`);
let failures = 0;
let wasDown = false;
while (!stopping) {
  let got = 0;
  try {
    await relayReplies();
    got = await relayTexts();
    if (wasDown) log("server reachable again");
    failures = 0;
    wasDown = false;
  } catch (err) {
    failures++;
    const wait = err instanceof Rejected ? 60_000 : Math.min(60_000, 1000 * 2 ** Math.min(failures, 6));
    if (err instanceof Rejected) log(`error: ${err.message}. Retrying in 60 s.`);
    else if (!wasDown || failures % 10 === 0) log(`server unreachable (${err instanceof Error ? err.message : "error"}), retrying with backoff (next in ${wait / 1000}s)`);
    wasDown = !(err instanceof Rejected);
    await sleep(wait);
    continue;
  }
  // A full batch means more may be waiting: go again soon.
  await sleep(got >= BATCH ? 100 : POLL_MS);
}
log("stopped");
