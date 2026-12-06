// GET /api/stage/photos — the newest bump photos for the projector's polaroid wall: first
// names, the event, and a photo URL (presigned R2 link when the photo is in R2; see ../photo-url).
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { firstName, handler } from "@/lib/http";
import { stagePhotoUrl } from "../photo-url";

export const dynamic = "force-dynamic";

export const GET = handler(async () => {
  const rows = await sql<{ a: string; b: string; an: string; bn: string; v: number; at: Date; event: string | null; k: string | null }[]>`
    select e.a, e.b, ua.name as an, ub.name as bn, e.photo_v as v, e.photo_at as at, l.title as event, e.photo_key as k
      from edges e
      join users ua on ua.id = e.a
      join users ub on ub.id = e.b
      left join lures l on l.id = e.photo_lure_id
     where e.photo_v > 0 and e.photo_at is not null
     order by e.photo_at desc
     limit 12`;
  return NextResponse.json(
    {
      photos: await Promise.all(rows.map(async (r) => ({
        key: `${r.a}_${r.b}_${r.v}`,
        names: `${firstName(r.an)} + ${firstName(r.bn)}`,
        event: r.event,
        url: await stagePhotoUrl(r.a, r.b, r.v, r.k),
        at: r.at,
      }))),
    },
    { headers: { "cache-control": "no-store" } },
  );
});
