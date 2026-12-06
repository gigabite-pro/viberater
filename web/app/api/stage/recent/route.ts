// GET /api/stage/recent — boot data for the projector: the newest event id (so /stage starts
// polling /api/stage/feed from "now" instead of replaying history), the last 150 events for the
// (scrollable) ticker, lure titles (checkin events only carry a lureId) and the event happening right now.
// Read-only. SMS payloads are reduced to the channel: the projector never shows texts or numbers.
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { handler } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handler(async () => {
  const [events, lures, [live]] = await Promise.all([
    sql<{ id: number; kind: string; payload: Record<string, unknown>; created_at: Date }[]>`
      select id, kind, payload, created_at from events order by id desc limit 150`,
    sql<{ id: string; title: string }[]>`select id, title from lures order by created_at desc limit 200`,
    sql<{ id: string; title: string; place: string | null; here: number }[]>`
      select l.id, l.title, l.place, (select count(*)::int from checkins k where k.lure_id = l.id) as here
        from lures l where l.starts_at <= now() + interval '1 hour' and l.ends_at > now()
       order by l.created_at desc limit 1`,
  ]);
  return NextResponse.json({
    lastId: events.length ? Number(events[0].id) : 0,
    events: events
      .reverse()
      .map((e) => ({
        id: Number(e.id),
        kind: e.kind,
        payload: e.kind === "sms" ? { channel: e.payload.channel } : e.payload,
        created_at: e.created_at,
      })),
    lures: Object.fromEntries(lures.map((l) => [l.id, l.title])),
    live: live ? { id: live.id, title: live.title, place: live.place, here: live.here } : null,
  });
});
