// Provider seam: every way a text can leave the server is a TextSender. lib/sms.ts picks
// which ones to use from SMS_TRANSPORT. To add a provider (LoopMessage, Blooio, …): write one
// object below, add its name to Transport in lib/sms.ts, and (if it can receive replies) a
// webhook route that VERIFIES the provider's signature before calling handleInboundSms.
import { imessageEnabled, sendIMessage } from "./imessage";

export interface TextSender {
  /** Shown in sms_log/stage events. */
  channel: "imessage" | "sms" | "sendblue";
  configured(): boolean;
  /** A failure falls through to the next sender (or to "simulated") instead of throwing. */
  softFail?: boolean;
  /** Sends one text or throws. Never logs the number or the body. */
  send(to: string, body: string): Promise<void>;
}

export const imessageSender: TextSender = {
  channel: "imessage",
  softFail: true,
  configured: imessageEnabled,
  send: sendIMessage,
};

export const twilioSender: TextSender = {
  channel: "sms",
  configured: () =>
    Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER),
  async send(to, body) {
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
  },
};

// Sendblue (hosted iMessage API). STUB, NOT VERIFIED against a real account: written from
// Sendblue's public docs (POST /api/send-message with sb-api-key-id / sb-api-secret-key headers).
// Before using it for real: check the request shape against their current docs, and add an
// inbound webhook route that checks Sendblue's webhook secret (never an open route: anyone
// could then fake a "YES" from any number). Until then SMS_TRANSPORT=sendblue only sends.
export const sendblueSender: TextSender = {
  channel: "sendblue",
  softFail: true,
  configured: () =>
    Boolean(process.env.SENDBLUE_API_KEY_ID && process.env.SENDBLUE_API_SECRET && process.env.SENDBLUE_FROM_NUMBER),
  async send(to, body) {
    const res = await fetch("https://api.sendblue.co/api/send-message", {
      method: "POST",
      headers: {
        "sb-api-key-id": process.env.SENDBLUE_API_KEY_ID!,
        "sb-api-secret-key": process.env.SENDBLUE_API_SECRET!,
        "content-type": "application/json",
      },
      body: JSON.stringify({ number: to, content: body, from_number: process.env.SENDBLUE_FROM_NUMBER }),
    });
    if (!res.ok) {
      console.error("sendblue send failed", res.status);
      throw new Error("sendblue_failed");
    }
  },
};
