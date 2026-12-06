// POST /api/twilio/inbound — Twilio Messaging webhook. Set it on the number in the
// Twilio console to https://<vercel>/api/twilio/inbound (HTTP POST).
import { createHmac, timingSafeEqual } from "node:crypto";
import { handleInboundSms } from "@/lib/intros";

const TWIML_EMPTY = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';

function validSignature(req: Request, params: URLSearchParams): boolean {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token) return true; // placeholder mode
  const signature = req.headers.get("x-twilio-signature");
  if (!signature) return false;
  // Twilio signs the exact public URL it called + sorted POST params.
  const url = process.env.PUBLIC_BASE_URL
    ? `${process.env.PUBLIC_BASE_URL.replace(/\/$/, "")}/api/twilio/inbound`
    : req.url;
  const data = [...params.keys()].sort().reduce((acc, k) => acc + k + (params.get(k) ?? ""), url);
  const expected = createHmac("sha1", token).update(data).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  const params = new URLSearchParams(await req.text());
  if (!validSignature(req, params)) return new Response("forbidden", { status: 403 });
  try {
    await handleInboundSms(params.get("From") ?? "", params.get("Body") ?? "");
  } catch (err) {
    console.error("twilio inbound failed:", err instanceof Error ? err.message : "unknown");
  }
  // Always 200 with empty TwiML; replies are sent via the REST API.
  return new Response(TWIML_EMPTY, { headers: { "Content-Type": "text/xml" } });
}
