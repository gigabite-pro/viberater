// GET /api/creator/fans — my crew (fans), people at my live events first. Tapping the fans
// number in creator mode opens this list.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { creatorFans, requireCreator } from "@/lib/creator";
import { handler } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  requireCreator(me);
  return NextResponse.json({ fans: await creatorFans(me) }, { headers: { "cache-control": "no-store" } });
});
