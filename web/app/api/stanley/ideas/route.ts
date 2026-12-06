// GET /api/stanley/ideas — ~5 content ideas + product ideas grounded in the creator's audience
// (cached 10 min per creator; ?fresh=1 regenerates). Auth: Authorization: Bearer vrk_…
import { NextResponse } from "next/server";
import { handler, HttpError } from "@/lib/http";
import { contentIdeas, requireStanleyCreator } from "@/lib/stanley";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const creatorId = await requireStanleyCreator(req);
  const fresh = new URL(req.url).searchParams.get("fresh") === "1";
  const ideas = await contentIdeas(creatorId, { fresh });
  if (!ideas) throw new HttpError(404, "creator_not_found");
  return NextResponse.json(ideas, { headers: { "cache-control": "no-store" } });
});
