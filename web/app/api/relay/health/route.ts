// GET /api/relay/health — is a relay online, and how deep is the queue?
// Auth: Authorization: Bearer <RELAY_TOKEN>. ok = a relay pulled in the last 30 s.
import { NextResponse } from "next/server";
import { handler } from "@/lib/http";
import { NO_STORE, relayHealth, requireRelay } from "@/lib/outbox";
import { smsTransport } from "@/lib/sms";

export const GET = handler(async (req: Request) => {
  requireRelay(req);
  return NextResponse.json({ transport: smsTransport(), ...(await relayHealth()) }, { headers: NO_STORE });
});
