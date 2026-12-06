// POST /api/find/ping { lat, lng, accuracy? } — my live location, shared only with people
// checked in to the same live event (see lib/find).
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { ping } from "@/lib/find";
import { handler, parseBody } from "@/lib/http";

const Body = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().min(0).max(10_000).nullish() });

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  return NextResponse.json(await ping(me, await parseBody(req, Body)));
});
