// POST /api/relay/ack — the relay reports how each claimed text went.
// Body: { results: [{ id, claim, ok, error?, permanent?, release? }] }.
//   ok: sent (accepted even after the lease ran out: it stops a second send)
//   error + permanent: this number can't get iMessage → failed (then Twilio if configured)
//   error: retried with backoff (15s, 1m, 4m, 16m), failed after RELAY_MAX_ATTEMPTS (5)
//   error + release: the relay can't send at all right now → requeued, attempt not counted
import { NextResponse } from "next/server";
import { z } from "zod";
import { handler, parseBody } from "@/lib/http";
import { ackTexts, NO_STORE, requireRelay } from "@/lib/outbox";

const Body = z.object({
  results: z
    .array(
      z.object({
        id: z.number().int().positive(),
        claim: z.uuid(),
        ok: z.boolean(),
        error: z.string().max(60).optional(),
        permanent: z.boolean().optional(),
        release: z.boolean().optional(),
      }),
    )
    .max(50),
});

export const POST = handler(async (req: Request) => {
  requireRelay(req);
  const { results } = await parseBody(req, Body);
  return NextResponse.json({ results: await ackTexts(results) }, { headers: NO_STORE });
});
