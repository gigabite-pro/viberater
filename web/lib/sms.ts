// Outbound texts. SMS_TRANSPORT picks the path (unset = "direct", exactly the demo setup):
//   direct    1. iMessage from this Mac (IMESSAGE_ENABLED=1, see lib/imessage.ts)
//             2. Twilio SMS (when configured; also the fallback for non-iMessage numbers)
//             3. "Placeholder mode": logged to sms_log and shown on /stage; /api/dev/reply
//                simulates the reply.
//   relay     Queued in the `outbox` table and returned at once; the Mac relay agent
//             (scripts/imessage-relay.mts) pulls, sends through Messages and acks. For a
//             server in the cloud. See lib/outbox.ts and CONTEXT.md §29.
//   twilio    Twilio only (simulated when it isn't configured).
//   sendblue  Sendblue hosted iMessage (stub, unverified; see lib/senders.ts), then Twilio.
//   simulated Never sends; log + /stage only.
// +1555 seed numbers are never texted on any transport.
import { sql } from "./db";
import { enqueueText } from "./outbox";
import { isFakePhone } from "./phone";
import { emit } from "./realtime";
import { imessageSender, sendblueSender, twilioSender, type TextSender } from "./senders";

export type Channel = "imessage" | "sms" | "sendblue" | "relay" | "simulated";
export type Transport = "direct" | "relay" | "twilio" | "sendblue" | "simulated";

export function smsTransport(): Transport {
  const t = (process.env.SMS_TRANSPORT ?? "").trim().toLowerCase();
  return t === "relay" || t === "twilio" || t === "sendblue" || t === "simulated" ? t : "direct";
}

export function twilioConfigured(): boolean {
  return twilioSender.configured();
}

/** True when real replies can arrive (Twilio webhook, the iMessage watcher, or the relay). */
export function inboundConfigured(): boolean {
  const t = smsTransport();
  if (t === "relay") return true;
  if (t === "simulated") return false;
  return twilioConfigured() || (t === "direct" && imessageSender.configured());
}

/** Tries each configured sender in order. A soft-fail sender (iMessage, Sendblue) falls
 *  through to the next one, then to "simulated"; a Twilio failure throws (as before). */
async function sendVia(senders: TextSender[], to: string, body: string): Promise<Channel> {
  for (const s of senders) {
    if (!s.configured()) continue;
    try {
      await s.send(to, body);
      return s.channel;
    } catch (err) {
      if (!s.softFail) throw err;
      console.warn(`${s.channel} send failed, falling back`);
    }
  }
  return "simulated";
}

export async function sendSms(
  to: string,
  body: string,
  opts: { dedupeKey?: string } = {},
): Promise<{ simulated: boolean; channel: Channel }> {
  const transport = smsTransport();
  let channel: Channel = "simulated";
  // RELAY_ENQUEUE_FAKE=1 is for tests only: it queues +1555 numbers too (the relay agent
  // never sends to them; in dry run it prints instead).
  const fake = isFakePhone(to) && !(transport === "relay" && process.env.RELAY_ENQUEUE_FAKE === "1");
  if (!fake) {
    if (transport === "relay") {
      await enqueueText(to, body, opts.dedupeKey);
      channel = "relay";
    } else if (transport === "direct") {
      channel = await sendVia([imessageSender, twilioSender], to, body);
    } else if (transport === "twilio") {
      channel = await sendVia([twilioSender], to, body);
    } else if (transport === "sendblue") {
      channel = await sendVia([sendblueSender, twilioSender], to, body);
    }
  }
  const simulated = channel === "simulated";
  await sql`insert into sms_log (direction, phone, body, simulated) values ('out', ${to}, ${body}, ${simulated})`;
  await emit("sms", { to: maskPhone(to), body, channel });
  return { simulated, channel };
}

export function maskPhone(p: string): string {
  return p.length > 4 ? `•••${p.slice(-4)}` : p;
}
