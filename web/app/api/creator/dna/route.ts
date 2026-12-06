// GET /api/creator/dna — my Audience DNA (aggregates only), or { dna: null } if too few fans.
import { NextResponse } from "next/server";
import { audienceDNA } from "@/lib/audience";
import { requireUser } from "@/lib/auth";
import { requireCreator } from "@/lib/creator";
import { handler } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  requireCreator(me);
  return NextResponse.json({ dna: await audienceDNA(me.id) });
});
