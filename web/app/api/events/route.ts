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
  const ids = events.map((e) => e.id);
  const tickets = new Map(
    ids.length
      ? (await sql<{ lure_id: string; code: number }[]>`select lure_id, code from tickets where user_id = ${me.id} and lure_id = any(${ids})`).map((r) => [r.lure_id, r.code])
      : [],
  );
  const going = new Map(
    ids.length
      ? (await sql<{ lure_id: string; n: number }[]>`
          select lure_id, count(distinct user_id)::int as n from (
            select lure_id, user_id from tickets where lure_id = any(${ids})
            union all select lure_id, user_id from checkins where lure_id = any(${ids})) x
          group by lure_id`).map((r) => [r.lure_id, r.n])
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
      ticket: tickets.get(e.id) ?? null,
      going: going.get(e.id) ?? e.here,
      pinned: e.lat !== null,
      checkedIn: mine.has(e.id),
      people: mine.has(e.id) ? await radar(me, e.id) : [],
    })),
  );
  return pollJson(req, { events: out });
});
