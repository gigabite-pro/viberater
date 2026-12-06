// GET /api/stanley/audience — a creator's audience vibes, aggregates only (lib/stanley.ts).
// Auth: Authorization: Bearer vrk_… (the creator's own key from /creator).
import { NextResponse } from "next/server";
import { handler, HttpError } from "@/lib/http";
import { audienceVibes, requireStanleyCreator } from "@/lib/stanley";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const creatorId = await requireStanleyCreator(req);
  const vibes = await audienceVibes(creatorId);
  if (!vibes) throw new HttpError(404, "creator_not_found");
  return NextResponse.json(vibes, { headers: { "cache-control": "no-store" } });
});
