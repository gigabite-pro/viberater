// In-app creator mode: any account can turn on creator mode (users.is_creator) and run its
// own community from the phone: drop events, Pod time, perks, Audience DNA.
import { interestLabel, isInterestSlug } from "@viberater/shared";
import { avatarInfo, avatarUrl } from "./avatar";
import type { UserRow } from "./db";
import { sql } from "./db";
import { firstName, HttpError } from "./http";
import { edgePhotoUrl } from "./photos";

export function requireCreator(me: UserRow) {
  if (!me.is_creator) throw new HttpError(403, "not_a_creator");
}

/** An event this creator owns or co-hosts (live or upcoming), else 404. */
export async function ownLure(me: UserRow, lureId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(lureId)) throw new HttpError(404, "no_such_event");
  const [l] = await sql<{ id: string }[]>`
    select id from lures where id = ${lureId} and (creator_id = ${me.id} or cohost_id = ${me.id})`;
  if (!l) throw new HttpError(404, "no_such_event");
  return l.id;
}

export async function creatorOverview(me: UserRow) {
  const [{ fans }] = await sql<{ fans: number }[]>`
    select count(*)::int as fans from fans_of(${me.id}) f where f.id <> ${me.id}`;
  const events = await sql<{
    id: string; title: string; place: string | null; starts_at: Date; ends_at: Date; pinned: boolean;
    here: number; going: number; perk_title: string | null; perk_url: string | null; photos: number; claims: number; pod_round: number | null;
    pod_active: boolean;
    host_name: string | null;
  }[]>`
    select l.id, l.title, l.place, l.starts_at, l.ends_at, (l.lat is not null) as pinned,
           case when l.creator_id = ${me.id} then null else (select name from users o where o.id = l.creator_id) end as host_name,
           (select count(*)::int from checkins k where k.lure_id = l.id) as here,
           (select count(distinct user_id)::int from (select user_id from tickets t where t.lure_id = l.id
              union select user_id from checkins k where k.lure_id = l.id) x) as going,
           l.perk_title, l.perk_url,
           (select count(*)::int from edges e where e.photo_lure_id = l.id) as photos,
           (select count(*)::int from perk_claims p where p.lure_id = l.id) as claims,
           (select max(round) from pods p where p.lure_id = l.id) as pod_round,
           exists (select 1 from pods p where p.lure_id = l.id and p.ended_at is null
                     and p.created_at > now() - interval '30 minutes'
                     and p.round = (select max(round) from pods p2 where p2.lure_id = l.id)) as pod_active
      from lures l where (l.creator_id = ${me.id} or l.cohost_id = ${me.id}) and l.ends_at > now()
     order by l.starts_at asc`;
  return {
    fans,
    events: events.map((e) => ({
      id: e.id, title: e.title, place: e.place, startsAt: e.starts_at, endsAt: e.ends_at, pinned: e.pinned,
      here: e.here, going: e.going, perkTitle: e.perk_title, perkUrl: e.perk_url, photos: e.photos, perkClaims: e.claims,
      podRound: e.pod_round,
      /** A pod round is live right now (End pod time closes it). */
      podActive: e.pod_active,
      /** Set when I'm co-hosting someone else's event: the owner's name. */
      hostName: e.host_name,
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

// ---------------------------------------------------------------- drill-downs (tappable stats)

export interface CrewPerson {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  /** A few of their interests (coarse labels only). */
  tags: string[];
  /** Checked in to one of my live events right now. */
  here: boolean;
}

function labels(tags: string[]): string[] {
  return tags.filter(isInterestSlug).map(interestLabel).slice(0, 3);
}

async function people(rows: { id: string; name: string; username: string; tags: string[]; here: boolean }[]): Promise<CrewPerson[]> {
  const faces = await avatarInfo(rows.map((r) => r.id));
  return rows.map((r) => ({
    id: r.id,
    name: firstName(r.name),
    username: r.username,
    avatarUrl: avatarUrl(r.id, faces.get(r.id)?.v),
    tags: labels(r.tags ?? []),
    here: r.here,
  }));
}

/** My crew: everyone who's a fan of mine, people at my live events first. */
export async function creatorFans(me: UserRow): Promise<CrewPerson[]> {
  const rows = await sql<{ id: string; name: string; username: string; tags: string[]; here: boolean }[]>`
    select u.id, u.name, u.username, u.tags,
           exists (select 1 from checkins k join lures l on l.id = k.lure_id
                    where k.user_id = u.id and (l.creator_id = ${me.id} or l.cohost_id = ${me.id})
                      and l.starts_at <= now() and l.ends_at > now()) as here
      from users u
     where u.id in (select id from fans_of(${me.id})) and u.id <> ${me.id}
     order by here desc, u.name
     limit 300`;
  return people(rows);
}

export interface EventPhoto {
  url: string;
  names: [string, string];
  at: Date;
}

/** The people behind an event's numbers: who's here, who's going, bump photos, 20% claims. */
export async function eventPeople(lureId: string) {
  const [here, going, claims, photos] = await Promise.all([
    sql<{ id: string; name: string; username: string; tags: string[]; here: boolean }[]>`
      select u.id, u.name, u.username, u.tags, true as here
        from checkins k join users u on u.id = k.user_id
       where k.lure_id = ${lureId} order by k.at desc limit 300`,
    sql<{ id: string; name: string; username: string; tags: string[]; here: boolean }[]>`
      select u.id, u.name, u.username, u.tags,
             exists (select 1 from checkins k where k.lure_id = ${lureId} and k.user_id = u.id) as here
        from users u
       where u.id in (select user_id from tickets where lure_id = ${lureId}
                      union select user_id from checkins where lure_id = ${lureId})
       order by here desc, u.name limit 300`,
    sql<{ id: string; name: string; username: string; tags: string[]; here: boolean }[]>`
      select u.id, u.name, u.username, u.tags,
             exists (select 1 from checkins k where k.lure_id = ${lureId} and k.user_id = u.id) as here
        from perk_claims p join users u on u.id = p.user_id
       where p.lure_id = ${lureId} order by p.at desc limit 300`,
    sql<{ a: string; b: string; an: string; bn: string; v: number; at: Date }[]>`
      select e.a, e.b, ua.name as an, ub.name as bn, e.photo_v as v, e.photo_at as at
        from edges e join users ua on ua.id = e.a join users ub on ub.id = e.b
       where e.photo_lure_id = ${lureId} and e.photo_v > 0
       order by e.photo_at desc nulls last limit 60`,
  ]);
  return {
    here: await people(here),
    going: await people(going),
    claims: await people(claims),
    photos: photos
      .map((p) => ({ url: edgePhotoUrl(p.a, p.b, p.v), names: [firstName(p.an), firstName(p.bn)] as [string, string], at: p.at }))
      .filter((p): p is EventPhoto => Boolean(p.url)),
  };
}
