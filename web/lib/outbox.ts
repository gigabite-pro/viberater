// Outbox + relay bookkeeping for SMS_TRANSPORT=relay (see lib/sms.ts, CONTEXT.md §29).
//
// Life of a text:  queued ──pull──▶ sending (lease) ──ack ok──▶ sent
//                    ▲                 │ ack fail (retryable): back to queued with backoff
//                    └─────────────────┤ lease expired (relay crashed): re-delivered
//                                      └ ack fail permanent / too many attempts / too old ▶ failed
//                                        (then Twilio, if configured, like the direct path)
// At-least-once: a relay that sent but crashed before its ack gets the row again; the relay's
// local sent-ledger re-acks it without sending twice.
import { createHash, timingSafeEqual } from "node:crypto";
import { sql } from "./db";
import { HttpError } from "./http";
import { twilioSender } from "./senders";

const MAX_ATTEMPTS = () => Math.max(1, Number(process.env.RELAY_MAX_ATTEMPTS) || 5);
/** Texts still queued after this many minutes are dropped ("Reply YES" a day late is worse than nothing). */
const MAX_AGE_MIN = () => Math.max(1, Number(process.env.RELAY_MAX_AGE_MIN) || 360);
/** A relay counts as online when it pulled within this many seconds. */
const ONLINE_SEC = 30;

// ---------------------------------------------------------------- auth

/** Relay routes exist only when RELAY_TOKEN is set (32+ chars). */
export function relayEnabled(): boolean {
  return (process.env.RELAY_TOKEN ?? "").length >= 32;
}

/** `Authorization: Bearer <RELAY_TOKEN>`, compared in constant time. Query strings are ignored. */
export function relayAuthorized(req: Request): boolean {
  const token = process.env.RELAY_TOKEN ?? "";
  if (token.length < 32) return false;
  const m = /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get("authorization") ?? "");
  if (!m) return false;
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(m[1]), digest(token));
}

/** Route guard: 404 when the relay is off (RELAY_TOKEN unset), 401 on a bad or missing token. */
export function requireRelay(req: Request): void {
  if (!relayEnabled()) throw new HttpError(404, "not_found");
  if (!relayAuthorized(req)) throw new HttpError(401, "unauthorized");
}

export const RELAY_ID = /^[A-Za-z0-9._-]{1,64}$/;
export const NO_STORE = { "cache-control": "no-store" };

const ERROR_CODE = /^[a-z0-9_:.-]{1,60}$/i;
const cleanError = (e: string | undefined) => (e && ERROR_CODE.test(e) ? e : "error");

// ---------------------------------------------------------------- enqueue

export async function enqueueText(phone: string, body: string, dedupeKey?: string): Promise<void> {
  await sql`
    insert into outbox (phone, body, dedupe_key) values (${phone}, ${body}, ${dedupeKey ?? null})
    on conflict (dedupe_key) do nothing`;
}

// ---------------------------------------------------------------- pull

export interface Claimed {
  id: number;
  claim: string;
  to: string;
  body: string;
  attempt: number;
}

/** Claims up to `max` due texts for `relayId` with a lease. Two relays never get the same row
 *  (SKIP LOCKED); a row whose lease ran out goes to whoever pulls next. */
export async function claimTexts(relayId: string, max: number, leaseSec: number): Promise<Claimed[]> {
  await sweep();
  if (max <= 0) return [];
  const rows = await sql<{ id: string; claim: string; phone: string; body: string; attempts: number }[]>`
    with c as (
      select id from outbox
       where (status = 'queued' and next_attempt_at <= now())
          or (status = 'sending' and claimed_until < now())
       order by id
       limit ${max}
       for update skip locked)
    update outbox o
       set status = 'sending', attempts = o.attempts + 1, claim = gen_random_uuid(),
           claimed_by = ${relayId}, claimed_until = now() + make_interval(secs => ${leaseSec}::int)
      from c
     where o.id = c.id
    returning o.id, o.claim, o.phone, o.body, o.attempts`;
  return rows
    .map((r) => ({ id: Number(r.id), claim: r.claim, to: r.phone, body: r.body, attempt: r.attempts }))
    .sort((a, b) => a.id - b.id);
}

/** Gives up on rows that are too old, or whose lease expired after the last allowed attempt. */
async function sweep(): Promise<void> {
  await sql`
    update outbox set status = 'failed', error = 'expired', claim = null, claimed_until = null
     where status in ('queued', 'sending')
       and created_at < now() - make_interval(mins => ${MAX_AGE_MIN()}::int)
       and (status = 'queued' or claimed_until < now())`;
  const exhausted = await sql<{ id: string; phone: string; body: string }[]>`
    update outbox set status = 'failed', error = coalesce(error, 'lease_expired'), claim = null, claimed_until = null
     where status = 'sending' and claimed_until < now() and attempts >= ${MAX_ATTEMPTS()}::int
    returning id, phone, body`;
  for (const r of exhausted) await twilioFallback(Number(r.id), r.phone, r.body);
}

// ---------------------------------------------------------------- ack

export interface AckResult {
  id: number;
  claim: string;
  ok: boolean;
  /** Short error code from the relay (never message content). */
  error?: string;
  /** This number can't get iMessages: don't retry. */
  permanent?: boolean;
  /** The relay itself can't send right now (no account, no permission): requeue without
   *  counting the attempt. */
  release?: boolean;
}

export type AckOutcome = "sent" | "already_sent" | "retry" | "failed" | "released" | "stale_claim";

export async function ackTexts(results: AckResult[]): Promise<{ id: number; outcome: AckOutcome }[]> {
  const out: { id: number; outcome: AckOutcome }[] = [];
  for (const r of results) out.push({ id: r.id, outcome: await ackOne(r) });
  return out;
}

async function ackOne(r: AckResult): Promise<AckOutcome> {
  if (r.ok) {
    // A relay saying "sent" is the truth even if its lease ran out: marking it sent is what
    // stops a second send. So any claim is accepted here.
    const [row] = await sql`
      update outbox set status = 'sent', sent_at = now(), channel = 'imessage', error = null,
                        claim = null, claimed_until = null
       where id = ${r.id} and status <> 'sent'
      returning id`;
    return row ? "sent" : "already_sent";
  }
  const error = cleanError(r.error);
  if (r.release) {
    const [row] = await sql`
      update outbox set status = 'queued', attempts = greatest(attempts - 1, 0), error = ${error},
                        next_attempt_at = now() + interval '30 seconds', claim = null, claimed_until = null
       where id = ${r.id} and claim = ${r.claim}::uuid and status = 'sending'
      returning id`;
    return row ? "released" : "stale_claim";
  }
  // Retry with backoff 15s, 1m, 4m, 16m…; give up when permanent or out of attempts.
  const [row] = await sql<{ id: string; status: string; phone: string; body: string }[]>`
    update outbox
       set status = case when ${Boolean(r.permanent)}::boolean or attempts >= ${MAX_ATTEMPTS()}::int then 'failed' else 'queued' end,
           next_attempt_at = now() + least(1800, 15 * power(4, greatest(attempts - 1, 0))) * interval '1 second',
           error = ${error}, claim = null, claimed_until = null
     where id = ${r.id} and claim = ${r.claim}::uuid and status = 'sending'
    returning id, status, phone, body`;
  if (!row) return "stale_claim";
  if (row.status === "failed") {
    await twilioFallback(r.id, row.phone, row.body);
    return "failed";
  }
  return "retry";
}

/** Same as the direct path: a number iMessage can't reach goes out as SMS when Twilio is set up. */
async function twilioFallback(id: number, phone: string, body: string): Promise<void> {
  if (!twilioSender.configured()) return;
  try {
    await twilioSender.send(phone, body);
    await sql`update outbox set status = 'sent', sent_at = now(), channel = 'sms' where id = ${id}`;
  } catch {
    // twilioSender already logged the status code
  }
}

// ---------------------------------------------------------------- heartbeat + health

export async function heartbeat(relayId: string, info: Record<string, unknown>): Promise<void> {
  await sql`
    insert into relay_heartbeats (relay_id, last_seen, info) values (${relayId}, now(), ${sql.json(info as never)})
    on conflict (relay_id) do update set last_seen = now(), info = excluded.info`;
}

export async function relayHealth() {
  const relays = await sql<{ relay_id: string; age: number; info: unknown }[]>`
    select relay_id, extract(epoch from now() - last_seen)::int as age, info
      from relay_heartbeats order by last_seen desc limit 5`;
  const [q] = await sql<{ queued: number; sending: number; sent24h: number; failed24h: number; oldest: number | null }[]>`
    select count(*) filter (where status = 'queued')::int as queued,
           count(*) filter (where status = 'sending')::int as sending,
           count(*) filter (where status = 'sent' and sent_at > now() - interval '1 day')::int as sent24h,
           count(*) filter (where status = 'failed' and created_at > now() - interval '1 day')::int as failed24h,
           extract(epoch from now() - min(created_at) filter (where status in ('queued', 'sending')))::int as oldest
      from outbox`;
  const online = relays.some((r) => r.age <= ONLINE_SEC);
  return {
    ok: online,
    relays: relays.map((r) => ({ id: r.relay_id, lastSeenSecAgo: r.age, online: r.age <= ONLINE_SEC, info: r.info })),
    queue: { queued: q.queued, sending: q.sending, sent24h: q.sent24h, failed24h: q.failed24h, oldestPendingSec: q.oldest },
  };
}

// ---------------------------------------------------------------- inbound dedupe

/** True the first time a chat.db message guid is seen. */
export async function firstInbound(guid: string): Promise<boolean> {
  const rows = await sql`insert into relay_inbound (guid) values (${guid}) on conflict do nothing returning guid`;
  return rows.length > 0;
}

export async function forgetInbound(guid: string): Promise<void> {
  await sql`delete from relay_inbound where guid = ${guid}`;
}
