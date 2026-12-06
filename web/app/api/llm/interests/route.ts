// POST /api/llm/interests — stateless. Never logs or stores the request body.
import { NextResponse } from "next/server";
import { z } from "zod";
import { countsToPicks, genreToInterest, mapGenres, mergePicks, type InterestPick } from "@viberater/shared";
import { extractInterests, llmAvailable } from "@/lib/llm";

const Body = z.object({
  artists: z.array(z.object({ name: z.string().max(200), genres: z.array(z.string().max(100)).max(20).optional() })).max(50),
  channels: z.array(z.object({ name: z.string().max(200), description: z.string().max(500).optional() })).max(50),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const { artists, channels } = parsed.data;

  // 1. Deterministic genre lookup first.
  const { counts } = mapGenres(artists.flatMap((a) => a.genres ?? []));
  const lookupPicks = countsToPicks(counts);

  // 2. Only the long tail goes to the model: channels + artists with no mappable genre.
  const tailArtists = artists.filter((a) => !(a.genres ?? []).some((g) => genreToInterest(g) !== null));
  let modelPicks: InterestPick[] = [];
  let source: "lookup" | "lookup+model" = "lookup";
  if (llmAvailable() && (tailArtists.length > 0 || channels.length > 0)) {
    try {
      modelPicks = await extractInterests({ artists: tailArtists, channels });
      source = "lookup+model";
    } catch {
      // Fall back to lookup only. Deliberately no error details: they could echo inputs.
      console.warn("llm/interests: model call failed, using lookup only");
    }
  }

  return NextResponse.json({ picks: mergePicks(lookupPicks, modelPicks), source });
}
