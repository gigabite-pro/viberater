// Outbound texts, in order of preference:
//   1. iMessage from the demo Mac (IMESSAGE_ENABLED=1, see lib/imessage.ts)
//   2. Twilio SMS (when configured; also the fallback for non-iMessage numbers)
//   3. "Placeholder mode": logged to sms_log and shown on /stage; /api/dev/reply
//      simulates the reply.
import { imessageEnabled, sendIMessage } from "./imessage";
import { sql } from "./db";
import { isFakePhone } from "./phone";
import { emit } from "./realtime";

export type Channel = "imessage" | "sms" | "simulated";

export function twilioConfigured(): boolean {
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER,
  );
}

/** True when real replies can arrive (Twilio webhook or the iMessage watcher). */
export function inboundConfigured(): boolean {
  return twilioConfigured() || imessageEnabled();
}

async function sendTwilio(to: string, body: string): Promise<void> {
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ To: to, From: process.env.TWILIO_PHONE_NUMBER!, Body: body }),
  });
  if (!res.ok) {
    console.error("twilio send failed", res.status);
    throw new Error("sms_failed");
  }
}

export async function sendSms(to: string, body: string): Promise<{ simulated: boolean; channel: Channel }> {
  let channel: Channel = "simulated";
  if (!isFakePhone(to)) {
    if (imessageEnabled()) {
      try {
        await sendIMessage(to, body);
        channel = "imessage";
      } catch (err) {
        console.warn("imessage send failed, falling back:", err instanceof Error ? err.message.split("\n")[0] : "unknown");
      }
    }
    if (channel === "simulated" && twilioConfigured()) {
      await sendTwilio(to, body);
      channel = "sms";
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
