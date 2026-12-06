// GET /api/stage/photos — the newest bump photos for the projector's polaroid wall: first
// names, the event, and a signed photo URL (which redirects to a short-lived R2 link).
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { firstName, handler } from "@/lib/http";
import { edgePhotoUrl } from "@/lib/photos";

export const dynamic = "force-dynamic";

export const GET = handler(async () => {
  const rows = await sql<{ a: string; b: string; an: string; bn: string; v: number; at: Date; event: string | null }[]>`
    select e.a, e.b, ua.name as an, ub.name as bn, e.photo_v as v, e.photo_at as at, l.title as event
      from edges e
      join users ua on ua.id = e.a
      join users ub on ub.id = e.b
      left join lures l on l.id = e.photo_lure_id
     where e.photo_v > 0 and e.photo_at is not null
     order by e.photo_at desc
     limit 12`;
  return NextResponse.json(
    {
      photos: rows.map((r) => ({
        key: `${r.a}_${r.b}_${r.v}`,
        names: `${firstName(r.an)} + ${firstName(r.bn)}`,
        event: r.event,
        url: edgePhotoUrl(r.a, r.b, r.v),
        at: r.at,
      })),
    },
    { headers: { "cache-control": "no-store" } },
  );
});
