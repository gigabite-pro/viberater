// GET /api/events — events from creators I follow; for ones I've checked into, the vibe
// radar (who else is here, my score with them, what we share as indexes + interests).
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { eventsFor, radar } from "@/lib/events";
import { firstName, handler, pollJson } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  const events = await eventsFor(me);
  const mine = new Set(
    events.length
      ? (await sql<{ lure_id: string }[]>`select lure_id from checkins where user_id = ${me.id} and lure_id = any(${events.map((e) => e.id)})`).map((r) => r.lure_id)
      : [],
  );
  const out = await Promise.all(
    events.map(async (e) => ({
      id: e.id,
      title: e.title,
      place: e.place,
      creatorName: firstName(e.creator_name),
      startsAt: e.starts_at,
      endsAt: e.ends_at,
      here: e.here,
      perk: e.perk_title ?? null,
      pinned: e.lat !== null,
      checkedIn: mine.has(e.id),
      people: mine.has(e.id) ? await radar(me, e.id) : [],
    })),
  );
  return pollJson(req, { events: out });
});
