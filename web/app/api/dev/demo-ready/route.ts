// POST /api/dev/demo-ready { reset? } — gets the two-phone stage demo ready (lib/demo-ready.ts):
// a live Maya event until midnight, presenter + Liam checked in, and with `reset` everything
// between them forgotten so the next bump is a brand-new match. Needs the demo key on Vercel.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireDemoKey } from "@/lib/demo-key";
import { handler, parseBody } from "@/lib/http";
import { ensureDemoReady } from "@/lib/demo-ready";

const Body = z.object({ reset: z.boolean().default(false) });

export const POST = handler(async (req: Request) => {
  requireDemoKey(req);
  const body = await parseBody(req, Body);
  return NextResponse.json(await ensureDemoReady({ reset: body.reset }), { headers: { "cache-control": "no-store" } });
});
