// POST /api/relay/inbound — a reply the Mac relay read from Messages (chat.db). Goes through
// the same handleInboundSms as Twilio and the on-Mac watcher (vouch YES/NO, Stan VIBE/LINK, STOP).
// Body: { from, body, guid? }. guid = the chat.db message guid: a retried POST with the same
// guid is answered "duplicate" and not handled twice.
import { NextResponse } from "next/server";
import { z } from "zod";
import { handler, parseBody } from "@/lib/http";
import { handleInboundSms } from "@/lib/intros";
import { firstInbound, forgetInbound, NO_STORE, requireRelay } from "@/lib/outbox";

const Body = z.object({
  from: z.string().min(1).max(100),
  body: z.string().min(1).max(2000),
  guid: z.string().min(1).max(100).optional(),
});

export const POST = handler(async (req: Request) => {
  requireRelay(req);
  const { from, body, guid } = await parseBody(req, Body);
  if (guid && !(await firstInbound(guid))) {
    return NextResponse.json({ result: "duplicate" }, { headers: NO_STORE });
  }
  try {
    return NextResponse.json({ result: await handleInboundSms(from, body) }, { headers: NO_STORE });
  } catch (err) {
    // Let the relay retry this one.
    if (guid) await forgetInbound(guid).catch(() => {});
    throw err;
  }
});
