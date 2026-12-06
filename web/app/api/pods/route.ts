// GET /api/pods — my Vibe Pod (colour, topic, the other members) in the latest round of a live
// event I'm checked in to, or { pod: null }.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handler } from "@/lib/http";
import { myPod } from "@/lib/pods";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  return NextResponse.json({ pod: await myPod(me) }, { headers: { "cache-control": "no-store" } });
});
