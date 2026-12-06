// In-app creator mode: any account can turn on creator mode (users.is_creator) and run its
// own community from the phone: drop events, Pod time, perks, Audience DNA.
import type { UserRow } from "./db";
import { sql } from "./db";
import { HttpError } from "./http";

export function requireCreator(me: UserRow) {
  if (!me.is_creator) throw new HttpError(403, "not_a_creator");
}

/** An event this creator owns (live or upcoming), else 404. */
export async function ownLure(me: UserRow, lureId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(lureId)) throw new HttpError(404, "no_such_event");
  const [l] = await sql<{ id: string }[]>`select id from lures where id = ${lureId} and creator_id = ${me.id}`;
  if (!l) throw new HttpError(404, "no_such_event");
  return l.id;
}

export async function creatorOverview(me: UserRow) {
  const [{ fans }] = await sql<{ fans: number }[]>`
    select count(distinct u.id)::int as fans from users u
     where u.id <> ${me.id} and (u.creator_id = ${me.id}
        or exists (select 1 from edges e where (e.a = u.id and e.b = ${me.id}) or (e.b = u.id and e.a = ${me.id})))`;
  const events = await sql<{
    id: string; title: string; place: string | null; starts_at: Date; ends_at: Date; pinned: boolean;
    here: number; going: number; perk_title: string | null; perk_url: string | null; photos: number; claims: number; pod_round: number | null;
  }[]>`
    select l.id, l.title, l.place, l.starts_at, l.ends_at, (l.lat is not null) as pinned,
           (select count(*)::int from checkins k where k.lure_id = l.id) as here,
           (select count(distinct user_id)::int from (select user_id from tickets t where t.lure_id = l.id
              union select user_id from checkins k where k.lure_id = l.id) x) as going,
           l.perk_title, l.perk_url,
           (select count(*)::int from edges e where e.photo_lure_id = l.id) as photos,
           (select count(*)::int from perk_claims p where p.lure_id = l.id) as claims,
           (select max(round) from pods p where p.lure_id = l.id) as pod_round
      from lures l where l.creator_id = ${me.id} and l.ends_at > now()
     order by l.starts_at asc`;
  return {
    fans,
    events: events.map((e) => ({
      id: e.id, title: e.title, place: e.place, startsAt: e.starts_at, endsAt: e.ends_at, pinned: e.pinned,
      here: e.here, going: e.going, perkTitle: e.perk_title, perkUrl: e.perk_url, photos: e.photos, perkClaims: e.claims,
      podRound: e.pod_round,
    })),
  };
}

/** Demo helper: make the seed people (fake +1555 numbers) fans of this creator. */
export async function loadDemoFans(me: UserRow, n = 18) {
  const seeds = await sql<{ id: string }[]>`
    select id from users where phone like '+1555%' and not is_creator and id <> ${me.id} and vibe is not null
     order by random() limit ${n}`;
  for (const s of seeds) await sql`insert into edges (a, b, source) values (${s.id}, ${me.id}, 'stan') on conflict do nothing`;
  return seeds.length;
}
