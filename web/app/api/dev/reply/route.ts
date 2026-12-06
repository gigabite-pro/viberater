// POST /api/dev/reply — simulates an inbound SMS (placeholder mode, or ALLOW_DEV_REPLY=1 as a demo backup).
// Closed when real replies can arrive (Twilio, or the relay in the cloud): it is unauthenticated,
// so anyone could otherwise fake a "YES" from any number.
import { NextResponse } from "next/server";
import { z } from "zod";
import { handler, HttpError, parseBody } from "@/lib/http";
import { handleInboundSms } from "@/lib/intros";
import { smsTransport, twilioConfigured } from "@/lib/sms";

const Body = z.object({ from: z.string().min(1).max(30), body: z.string().min(1).max(500) });

export const POST = handler(async (req: Request) => {
  if ((twilioConfigured() || smsTransport() === "relay") && process.env.ALLOW_DEV_REPLY !== "1") throw new HttpError(404, "not_found");
  const { from, body } = await parseBody(req, Body);
  return NextResponse.json({ result: await handleInboundSms(from, body) });
});
