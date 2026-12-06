// Creator events ("lures"). A creator drops an event -> every fan gets a text. Fans check in
// at the place -> the "vibe radar" shows who else is here and what you share, and the best
// new match gets a "someone here shares your vibe on X" text (capped per event).
import { interestLabel, isInterestSlug, OFFER_PERK, offerSms, vibeScore } from "@viberater/shared";
import { avatarInfo, avatarUrl } from "./avatar";
import { sql, USER_COLS, type UserRow } from "./db";
import { firstName, HttpError } from "./http";
import { vibeUserCount } from "./stats";
import { emit } from "./realtime";
import { sendSms } from "./sms";
import { appLink } from "./stan";

export const STAN_HQ = { lat: 43.6446, lng: -79.3707, place: "Stan HQ, 100 Queens Quay E" };
const NUDGE_MIN_SCORE = 55;
const NUDGES_PER_EVENT = 2;
/** The radar shows the strongest vibes in the room, not all of a 5,000-person crowd. */
const RADAR_LIMIT = 60;

export interface Lure {
  id: string; creator_id: string; creator_name: string; title: string; place: string | null;
  lat: number | null; lng: number | null; radius_m: number; starts_at: Date; ends_at: Date; here: number;
  perk_title?: string | null;
}

const when = (d: Date) =>
  d.toLocaleString("en-CA", { timeZone: "America/Toronto", weekday: "short", hour: "numeric", minute: "2-digit" });

/** Fans of a creator: joined through their Stan page or connected to them. */
async function fansOf(creatorId: string) {
  return sql<{ id: string; name: string; phone: string | null }[]>`
    select u.id, u.name, u.phone from fans_of(${creatorId}) f join users u on u.id = f.id where u.id <> ${creatorId}`;
}

export async function createEvent(
  creatorId: string,
  e: {
    title: string; place?: string | null; lat?: number | null; lng?: number | null; startsAt: Date; endsAt: Date;
    radiusM?: number; perkTitle?: string | null; perkUrl?: string | null;
  },
) {
  // Every event carries the member offer (join on Vibe-Rater -> 20% off) unless the creator set another perk.
  const perkTitle = e.perkTitle?.trim() || OFFER_PERK;
  const [lure] = await sql<{ id: string }[]>`
    insert into lures (creator_id, title, place, lat, lng, radius_m, starts_at, ends_at, perk_title, perk_url)
    values (${creatorId}, ${e.title}, ${e.place ?? null}, ${e.lat ?? null}, ${e.lng ?? null}, ${e.radiusM ?? 1500},
            ${e.startsAt}, ${e.endsAt}, ${perkTitle}, ${e.perkUrl ?? null})
    returning id`;
  const [creator] = await sql<{ name: string }[]>`select name from users where id = ${creatorId}`;
  const fans = await fansOf(creatorId);
  const msg =
    `${firstName(creator.name)} just dropped an event: ${e.title}` +
    (e.place ? ` · ${e.place}` : "") + ` · ${when(e.startsAt).replace(/\.$/, "")}.\n` +
    (perkTitle === OFFER_PERK ? offerSms(e.title) : `Join on Vibe-Rater → ${perkTitle}`) +
    ` 🎟️ Check in there to unlock it + see who shares your vibe: ${appLink()}`;
  let texted = 0;
  for (const f of fans) {
    if (!f.phone) continue;
    try {
      const r = await sendSms(f.phone, msg);
      if (!r.simulated) texted++;
    } catch {
      // one bad number never blocks the rest
    }
  }
  await emit("lure", { lureId: lure.id, title: e.title, creator: firstName(creator.name), fans: fans.length });
  return { id: lure.id, fans: fans.length, texted };
}

/** Events from creators I follow that haven't ended (plus an hour of grace). */
export async function eventsFor(me: UserRow): Promise<Lure[]> {
  return sql<Lure[]>`
    select l.id, l.creator_id, c.name as creator_name, l.title, l.place, l.lat, l.lng, l.radius_m,
           l.starts_at, l.ends_at, (select count(*)::int from checkins k where k.lure_id = l.id) as here, l.perk_title
      from lures l join users c on c.id = l.creator_id
     where l.ends_at > now() - interval '1 hour'
       and (l.creator_id = ${me.creator_id ?? null}::uuid
            or exists (select 1 from edges e where (e.a = ${me.id} and e.b = l.creator_id) or (e.b = ${me.id} and e.a = l.creator_id)))
     order by l.starts_at asc`;
}

function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371e3, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export interface RadarPerson {
  id: string; name: string; username: string; avatarUrl: string | null; friend: boolean;
  score: number; sharedIdx: number[]; sharedInterests: string[];
}

/** My vibe with each of `ids` (same formula as matches), strongest first. */
export async function vibesWith(me: UserRow, ids: string[], limit?: number): Promise<RadarPerson[]> {
  if (!ids.length) return [];
  return vibesWhere(me, sql`f.id = any(${ids})`, limit);
}

/**
 * Scores everyone matching `where` (alias f). With `limit`, only the best candidates by
 * similarity (nudged up when any item is shared) get the full per-item treatment.
 */
async function vibesWhere(me: UserRow, where: ReturnType<typeof sql>, limit?: number): Promise<RadarPerson[]> {
  const rows = await sql<{
    id: string; name: string; username: string; confidence: number; similarity: number | null; friend: boolean;
    shared_idx: number[]; shared_hashes: string[]; shared_tags: string[];
  }[]>`
    with mine as (select u.id, u.vibe, u.entity_hashes, u.tags, cen.c, u.vibe - cen.c as mv
                    from users u, (select c from centroid where id = 1) cen where u.id = ${me.id}),
    cand as (
      select f.id, f.name, f.username, f.confidence, f.entity_hashes, f.tags,
             case when mine.vibe is null or f.vibe is null then null
                  else 1 - (mine.mv <=> (f.vibe - mine.c)) end as similarity,
             coalesce(f.entity_hashes && mine.entity_hashes, false) as has_shared
        from users f cross join mine
       where ${where} and f.id <> mine.id
       ${limit ? sql`order by coalesce(1 - (mine.mv <=> (f.vibe - mine.c)), -2) + case when f.entity_hashes && mine.entity_hashes then 0.25 else 0 end desc
                     limit ${limit}` : sql``}
    )
    select f.id, f.name, f.username, f.confidence, f.similarity,
           exists (select 1 from edges e where (e.a = mine.id and e.b = f.id) or (e.b = mine.id and e.a = f.id)) as friend,
           case when f.has_shared then array(select array_position(mine.entity_hashes, h) - 1 from unnest(mine.entity_hashes) h
                                            where h = any(f.entity_hashes)) else '{}'::int[] end as shared_idx,
           case when f.has_shared then array(select h from unnest(mine.entity_hashes) h where h = any(f.entity_hashes))
                else '{}'::text[] end as shared_hashes,
           array(select t from unnest(mine.tags) t where t = any(f.tags)) as shared_tags
      from cand f cross join mine`;
  const allShared = [...new Set(rows.flatMap((r) => r.shared_hashes))];
  const [counts, total, faces] = await Promise.all([
    allShared.length
      ? sql<{ hash: string; n: string }[]>`select * from hash_counts(${allShared})`
      : Promise.resolve([] as { hash: string; n: string }[]),
    vibeUserCount(),
    avatarInfo(rows.map((r) => r.id)),
  ]);
  const countByHash = new Map(counts.map((c) => [c.hash, Number(c.n)]));
  return rows
    .map((r) => ({
      id: r.id,
      name: firstName(r.name),
      username: r.username,
      avatarUrl: avatarUrl(r.id, faces.get(r.id)?.v),
      friend: r.friend,
      score:
        r.similarity === null
          ? 0
          : vibeScore({
              similarity: Number(r.similarity),
              confidence: Math.min(me.confidence, r.confidence),
              sharedHashCounts: r.shared_hashes.map((h) => countByHash.get(h) ?? 1),
              totalUsers: total,
            }).score,
      sharedIdx: r.shared_idx,
      sharedInterests: r.shared_tags,
    }))
    .sort((a, b) => b.score - a.score);
}

export async function radar(me: UserRow, lureId: string): Promise<RadarPerson[]> {
  return vibesWhere(me, sql`f.id in (select k.user_id from checkins k where k.lure_id = ${lureId})`, RADAR_LIMIT);
}

/** Who to tell about whom: text `user` that someone here shares their vibe (capped). */
async function nudge(lure: Lure, user: UserRow, other: RadarPerson) {
  if (!user.phone || other.score < NUDGE_MIN_SCORE) return;
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from lure_nudges where lure_id = ${lure.id} and user_id = ${user.id}`;
  if (n >= NUDGES_PER_EVENT) return;
  const r = await sql`insert into lure_nudges (lure_id, user_id, other_id) values (${lure.id}, ${user.id}, ${other.id})
                      on conflict do nothing returning user_id`;
  if (!r.length) return;
  // The server only knows shared INTERESTS (items are hashes); the app names the exact thing.
  const topic = other.sharedInterests.find(isInterestSlug);
  const on = topic ? `on ${interestLabel(topic).toLowerCase()}` : "big time";
  await sendSms(
    user.phone,
    `👀 Someone at ${lure.title} shares your vibe ${on} (${other.score}% match). Open Vibe-Rater to see who (your 20% off is in there too): ${appLink()}`,
  ).catch(() => {});
}

async function getLure(id: string): Promise<Lure | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [l] = await sql<Lure[]>`
    select l.id, l.creator_id, c.name as creator_name, l.title, l.place, l.lat, l.lng, l.radius_m,
           l.starts_at, l.ends_at, (select count(*)::int from checkins k where k.lure_id = l.id) as here, l.perk_title
      from lures l join users c on c.id = l.creator_id where l.id = ${id}`;
  return l ?? null;
}

export async function checkIn(
  me: UserRow,
  lureId: string,
  at?: { lat: number; lng: number } | null,
  opts: { anyone?: boolean } = {},
) {
  const lure = opts.anyone ? await getLure(lureId) : (await eventsFor(me)).find((l) => l.id === lureId);
  if (!lure) throw new HttpError(404, "no_such_event");
  if (lure.lat !== null && lure.lng !== null && at) {
    const d = distanceM({ lat: lure.lat, lng: lure.lng }, at);
    if (d > lure.radius_m) throw new HttpError(403, `too_far:${Math.round(d)}`);
  }
  const fresh = await sql`insert into checkins (user_id, lure_id) values (${me.id}, ${lureId})
                          on conflict do nothing returning user_id`;
  const people = await radar(me, lureId);
  // Joining + checking in is what unlocks the member perk (20% off at the event).
  if (lure.perk_title) {
    await sql`insert into perk_claims (lure_id, user_id) values (${lureId}, ${me.id}) on conflict do nothing`;
  }
  if (fresh.length) {
    await emit("checkin", { lureId, userId: me.id, name: firstName(me.name), here: lure.here + 1 });
    // The best NEW person in the room hears about me, and I hear about them.
    const best = people.find((p) => !p.friend) ?? people[0];
    if (best) {
      await nudge(lure, me, best);
      const [them] = await sql<UserRow[]>`select ${USER_COLS} from users where id = ${best.id}`;
      const back = (await vibesWith(them, [me.id]))[0];
      if (them && back) await nudge(lure, them, back);
    }
  }
  return { lure, people };
}

/** Demo: fill the room with seed people (plus Sarah), picked to vibe with the real attendees. */
export async function addDemoCrowd(lureId: string, n = 7) {
  const lure = await getLure(lureId);
  if (!lure) throw new HttpError(404, "no_such_event");
  const [target] = await sql<{ id: string }[]>`
    select u.id from users u
     where u.vibe is not null and u.phone not like '+1555%' and not u.is_creator
       and (exists (select 1 from checkins k where k.lure_id = ${lureId} and k.user_id = u.id)
            or u.creator_id = ${lure.creator_id}
            or exists (select 1 from edges e where (e.a = u.id and e.b = ${lure.creator_id}) or (e.b = u.id and e.a = ${lure.creator_id})))
     order by exists (select 1 from checkins k where k.lure_id = ${lureId} and k.user_id = u.id) desc, u.updated_at desc
     limit 1`;
  const crowd = await sql<UserRow[]>`
    select ${USER_COLS} from users u
     where u.phone like '+1555%' and u.vibe is not null and not u.is_creator
       and not exists (select 1 from checkins k where k.lure_id = ${lureId} and k.user_id = u.id)
     order by (u.username in ('sarah', 'liam')) desc,
              ${target ? sql`u.vibe <=> (select vibe from users where id = ${target.id})` : sql`random()`}
     limit ${n + 1}`;
  for (const u of crowd) await checkIn(u, lureId, null, { anyone: true });
  return crowd.length;
}

export async function setPerk(lureId: string, title: string | null, url: string | null) {
  await sql`update lures set perk_title = ${title}, perk_url = ${url} where id = ${lureId}`;
}

export async function endEvent(lureId: string) {
  await sql`update lures set ends_at = now() - interval '2 hours' where id = ${lureId}`;
}

export async function creatorDashboard() {
  const creators = await sql<{ id: string; name: string; username: string; fans: number }[]>`
    select c.id, c.name, c.username,
           (select count(*)::int from fans_of(c.id) f where f.id <> c.id) as fans
      from users c where c.is_creator order by c.created_at`;
  const live = await sql<(Lure & { creator_username: string; perk_title: string | null; perk_url: string | null; claims: number; photos: number; pod_active: boolean })[]>`
    select l.id, l.creator_id, c.name as creator_name, c.username as creator_username, l.title, l.place, l.lat, l.lng,
           l.radius_m, l.starts_at, l.ends_at, (select count(*)::int from checkins k where k.lure_id = l.id) as here,
           l.perk_title, l.perk_url, (select count(*)::int from perk_claims p where p.lure_id = l.id) as claims,
           (select count(*)::int from edges e where e.photo_lure_id = l.id) as photos,
           exists (select 1 from pods p where p.lure_id = l.id and p.ended_at is null
                     and p.created_at > now() - interval '30 minutes'
                     and p.round = (select max(round) from pods p2 where p2.lure_id = l.id)) as pod_active
      from lures l join users c on c.id = l.creator_id
     where l.ends_at > now() order by l.starts_at desc`;
  return { creators, live };
}
