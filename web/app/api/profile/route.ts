// POST /api/profile — the ONLY profile upload: interest picks + client-side hashes.
// Raw Spotify/YouTube data never reaches this route.
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  dataConfidence, INTEREST_SLUGS, isHexHash, mergePicks, picksToVector, toPgVector,
} from "@viberater/shared";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { firstName, handler, HttpError, parseBody } from "@/lib/http";
import { pepper } from "@/lib/pepper";
import { emit } from "@/lib/realtime";
import { syncedCounts } from "@/lib/synced";
import { dropSecondDegree } from "@/lib/matches";

const Body = z.object({
  picks: z
    .array(z.object({ slug: z.enum(INTEREST_SLUGS as [string, ...string[]]), weight: z.union([z.literal(1), z.literal(2), z.literal(3)]) }))
    .min(1)
    .max(48),
  /** sha256("vr1|" + id) computed on the phone, in the phone's own order. */
  entityHashes: z.array(z.string()).max(200).default([]),
});

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  const body = await parseBody(req, Body);
  if (!body.entityHashes.every(isHexHash)) throw new HttpError(400, "bad_hash");

  const picks = mergePicks(body.picks);
  const vibe = picksToVector(picks);
  const tags = picks.filter((p) => p.weight >= 2).map((p) => p.slug);
  const stored = body.entityHashes.map(pepper);
  const confidence = dataConfidence(picks.length);

  await sql`
    update users set vibe = ${toPgVector(vibe)}::vector, tags = ${tags}, entity_hashes = ${stored},
           confidence = ${confidence}, updated_at = now()
     where id = ${me.id}`;
  await sql`select refresh_centroid()`;
  dropSecondDegree(me.id);
  await emit("profile", { userId: me.id, name: firstName(me.name), tags: tags.slice(0, 3) });

  const synced = await syncedCounts(me.id);
  return NextResponse.json({
    receipt: {
      vibe, tags, entityHashes: stored.length, confidence,
      synced, rawDataStored: synced.artists + synced.tracks + synced.channels > 0,
    },
  });
});
