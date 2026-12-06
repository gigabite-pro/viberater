// GET /api/creator — my creator overview: fan count and my live/upcoming events with stats.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { creatorOverview, requireCreator } from "@/lib/creator";
import { handler } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  requireCreator(me);
  return NextResponse.json(await creatorOverview(me), { headers: { "cache-control": "no-store" } });
});
