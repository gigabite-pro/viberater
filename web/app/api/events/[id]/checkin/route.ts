// POST /api/events/:id/checkin { lat?, lng? } — I'm here. Checks the distance when both the
// event and the phone have a location, then returns the vibe radar for the room.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { checkIn } from "@/lib/events";
import { handler, parseBody } from "@/lib/http";

const Body = z.object({ lat: z.number().min(-90).max(90).optional(), lng: z.number().min(-180).max(180).optional() });

export const POST = handler(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const me = await requireUser(req);
  const { id } = await ctx.params;
  const body = await parseBody(req, Body);
  const at = body.lat !== undefined && body.lng !== undefined ? { lat: body.lat, lng: body.lng } : null;
  const { people } = await checkIn(me, id, at);
  return NextResponse.json({ ok: true, people });
});
