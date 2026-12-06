// POST /api/dev/inbound — the iMessage reply watcher (instrumentation-node.ts) hands each
// inbound message here instead of calling handleInboundSms directly, so replies always run
// the CURRENT code (instrumentation is loaded once at server start and never hot-reloads).
// Auth: a random per-process token the watcher puts in process.env at startup.
import { NextResponse } from "next/server";
import { z } from "zod";
import { handler, HttpError, parseBody } from "@/lib/http";
import { handleInboundSms } from "@/lib/intros";

const Body = z.object({ from: z.string().min(1).max(100), body: z.string().min(1).max(2000) });

export const POST = handler(async (req: Request) => {
  const token = process.env.VR_INBOUND_TOKEN;
  if (!token || req.headers.get("x-vr-inbound-token") !== token) throw new HttpError(404, "not_found");
  const { from, body } = await parseBody(req, Body);
  return NextResponse.json({ result: await handleInboundSms(from, body) });
});
