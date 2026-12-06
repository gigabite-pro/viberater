// GET /api/stage/feed?after=<id> — event log for the projector (polling fallback for Realtime).
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { handler } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const after = Number(new URL(req.url).searchParams.get("after") ?? 0) || 0;
  const events = await sql<{ id: number; kind: string; payload: unknown; created_at: Date }[]>`
    select id, kind, payload, created_at from events where id > ${after} order by id asc limit 100`;
  return NextResponse.json({ events: events.map((e) => ({ ...e, id: Number(e.id) })) });
});
