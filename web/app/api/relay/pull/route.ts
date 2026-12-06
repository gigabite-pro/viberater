// POST /api/relay/pull — the Mac relay agent claims texts to send (and checks in).
// Auth: Authorization: Bearer <RELAY_TOKEN>. Body: { relayId, max?, leaseSec?, info? }.
// Each text comes with a lease: ack it (POST /api/relay/ack) before the lease ends, or it is
// handed out again. max: 0 is a plain heartbeat.
import { NextResponse } from "next/server";
import { z } from "zod";
import { handler, parseBody } from "@/lib/http";
import { claimTexts, heartbeat, NO_STORE, RELAY_ID, requireRelay } from "@/lib/outbox";
import { smsTransport } from "@/lib/sms";

const Body = z.object({
  relayId: z.string().regex(RELAY_ID),
  max: z.number().int().min(0).max(20).default(5),
  leaseSec: z.number().int().min(30).max(600).default(120),
  // What the relay reports about itself (shown in /api/relay/health). No message data.
  info: z
    .object({
      version: z.string().max(20).optional(),
      dryRun: z.boolean().optional(),
      inbound: z.boolean().optional(),
      chatDb: z.enum(["ok", "error", "off"]).optional(),
      sent: z.number().int().min(0).optional(),
      failed: z.number().int().min(0).optional(),
      received: z.number().int().min(0).optional(),
      startedAt: z.string().max(40).optional(),
    })
    .default({}),
});

export const POST = handler(async (req: Request) => {
  requireRelay(req);
  const { relayId, max, leaseSec, info } = await parseBody(req, Body);
  await heartbeat(relayId, info);
  // Only hand out texts when the server is actually in relay mode.
  const texts = smsTransport() === "relay" ? await claimTexts(relayId, max, leaseSec) : [];
  return NextResponse.json({ texts, transport: smsTransport() }, { headers: NO_STORE });
});
