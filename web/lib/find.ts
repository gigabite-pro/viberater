// Find My Vibe-Rater (Expo Go version: GPS + compass + "flash their screen"). A location is
// only ever shared with people checked in to the SAME live event, and goes stale after 2
// minutes. Indoors GPS is ±10-30 m, so the flash beacon does the last few metres.
import { sql, type UserRow } from "./db";
import { firstName, HttpError } from "./http";

const FRESH_S = 120;
const BEACON_S = 20;

// Dev, one phone: stand-ins that walk toward you (a dev_walkers row, so it works on Vercel's
// many instances): each time you look them up, they've moved closer by speed × elapsed, with a
// little wobble.
async function stepWalker(otherId: string, meId: string) {
  const [w] = await sql<{ speed: number; dt: number }[]>`
    update dev_walkers d set last_at = now() from (select last_at from dev_walkers where user_id = ${otherId} for update) old
     where d.user_id = ${otherId} and d.toward = ${meId}
     returning d.speed, least(extract(epoch from now() - old.last_at), 10)::float8 as dt`;
  if (!w) return;
  const [mine] = await sql<{ lat: number; lng: number }[]>`select lat, lng from event_locations where user_id = ${meId}`;
  const [theirs] = await sql<{ lat: number; lng: number }[]>`select lat, lng from event_locations where user_id = ${otherId}`;
  if (!mine || !theirs) return;
  const dt = w.dt;
  const mPerLat = 111_320, mPerLng = 111_320 * Math.cos((mine.lat * Math.PI) / 180);
  const dy = (mine.lat - theirs.lat) * mPerLat, dx = (mine.lng - theirs.lng) * mPerLng;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) {
    await sql`delete from dev_walkers where user_id = ${otherId}`;
    await sql`insert into beacons (from_user, to_user, until) values (${otherId}, ${meId}, now() + make_interval(secs => ${BEACON_S}))
              on conflict (from_user, to_user) do update set until = excluded.until`;
    return;
  }
  const step = Math.min(w.speed * dt, dist - 2);
  const jitter = () => (Math.random() - 0.5) * 2.5;
  const ny = theirs.lat + ((dy / dist) * step + jitter()) / mPerLat;
  const nx = theirs.lng + ((dx / dist) * step + jitter()) / mPerLng;
  await sql`update event_locations set lat = ${ny}, lng = ${nx}, accuracy_m = 6, updated_at = now() where user_id = ${otherId}`;
}

/** The live event we're both checked in to, if any. */
async function sharedLure(a: string, b: string): Promise<{ id: string; title: string } | null> {
  const [l] = await sql<{ id: string; title: string }[]>`
    select l.id, l.title from lures l
     where l.ends_at > now() and l.starts_at < now() + interval '30 minutes'
       and exists (select 1 from checkins k where k.lure_id = l.id and k.user_id = ${a})
       and exists (select 1 from checkins k where k.lure_id = l.id and k.user_id = ${b})
     order by l.starts_at desc limit 1`;
  return l ?? null;
}

export async function ping(me: UserRow, at: { lat: number; lng: number; accuracy?: number | null }) {
  const [lure] = await sql<{ id: string }[]>`
    select l.id from lures l join checkins k on k.lure_id = l.id and k.user_id = ${me.id}
     where l.ends_at > now() order by l.starts_at desc limit 1`;
  if (!lure) throw new HttpError(403, "not_checked_in");
  await sql`
    insert into event_locations (user_id, lure_id, lat, lng, accuracy_m, updated_at)
    values (${me.id}, ${lure.id}, ${at.lat}, ${at.lng}, ${at.accuracy ?? null}, now())
    on conflict (user_id) do update set lure_id = excluded.lure_id, lat = excluded.lat, lng = excluded.lng,
      accuracy_m = excluded.accuracy_m, updated_at = now()`;
  return { ok: true };
}

export async function locate(me: UserRow, otherId: string) {
  const lure = await sharedLure(me.id, otherId);
  if (!lure) throw new HttpError(403, "not_at_same_event");
  await stepWalker(otherId, me.id);
  const [loc] = await sql<{ lat: number; lng: number; accuracy_m: number | null; age_s: number }[]>`
    select lat, lng, accuracy_m, extract(epoch from now() - updated_at)::int as age_s
      from event_locations where user_id = ${otherId} and lure_id = ${lure.id}
       and updated_at > now() - make_interval(secs => ${FRESH_S})`;
  return { event: lure.title, location: loc ? { lat: loc.lat, lng: loc.lng, accuracy: loc.accuracy_m, ageS: loc.age_s } : null };
}

export async function beacon(me: UserRow, otherId: string) {
  if (!(await sharedLure(me.id, otherId))) throw new HttpError(403, "not_at_same_event");
  await sql`insert into beacons (from_user, to_user, until) values (${me.id}, ${otherId}, now() + make_interval(secs => ${BEACON_S}))
            on conflict (from_user, to_user) do update set until = excluded.until`;
  return { ok: true, seconds: BEACON_S };
}

/** "They found me": stop that person's flash on my screen. */
export async function ackBeacon(me: UserRow, fromId: string) {
  await sql`delete from beacons where to_user = ${me.id} and from_user = ${fromId}`;
  return { ok: true };
}

/** Who's flashing my screen right now. */
export async function incoming(me: UserRow) {
  const rows = await sql<{ id: string; name: string; left_s: number }[]>`
    select u.id, u.name, extract(epoch from b.until - now())::int as left_s
      from beacons b join users u on u.id = b.from_user
     where b.to_user = ${me.id} and b.until > now() order by b.until desc`;
  return rows.map((r) => ({ id: r.id, name: firstName(r.name), leftS: r.left_s }));
}

/** Dev, one phone: put `other` ~`meters` from my last ping (checked in to my event), and
 *  optionally have them flash MY screen. */
export async function devPlace(me: UserRow, otherId: string, meters: number, beaconMe: boolean, walk = false) {
  const [mine] = await sql<{ lure_id: string; lat: number; lng: number }[]>`
    select lure_id, lat, lng from event_locations where user_id = ${me.id}`;
  if (!mine) throw new HttpError(409, "ping_first");
  const bearing = Math.random() * 2 * Math.PI;
  const dLat = (meters * Math.cos(bearing)) / 111_320;
  const dLng = (meters * Math.sin(bearing)) / (111_320 * Math.cos((mine.lat * Math.PI) / 180));
  await sql`insert into checkins (user_id, lure_id) values (${otherId}, ${mine.lure_id}) on conflict do nothing`;
  await sql`
    insert into event_locations (user_id, lure_id, lat, lng, accuracy_m, updated_at)
    values (${otherId}, ${mine.lure_id}, ${mine.lat + dLat}, ${mine.lng + dLng}, 8, now())
    on conflict (user_id) do update set lure_id = excluded.lure_id, lat = excluded.lat, lng = excluded.lng,
      accuracy_m = excluded.accuracy_m, updated_at = now()`;
  if (walk) {
    await sql`insert into dev_walkers (user_id, toward, speed, last_at) values (${otherId}, ${me.id}, 1.5, now())
              on conflict (user_id) do update set toward = excluded.toward, speed = excluded.speed, last_at = now()`;
  } else await sql`delete from dev_walkers where user_id = ${otherId}`;
  if (beaconMe) {
    await sql`insert into beacons (from_user, to_user, until) values (${otherId}, ${me.id}, now() + make_interval(secs => ${BEACON_S}))
              on conflict (from_user, to_user) do update set until = excluded.until`;
  }
  return { ok: true };
}

// ---- UWB mode (Apple Nearby Interaction) ------------------------------------------------
// Each phone posts its discovery token addressed to ONE person; only that person can read it,
// and only while we're both checked in to the same live event. Tokens are never logged.
const UWB_FRESH_S = 120;

/** Store my token for `otherId`, and hand back theirs for me if they've posted one. */
export async function postUwbToken(me: UserRow, otherId: string, token: string) {
  const lure = await sharedLure(me.id, otherId);
  if (!lure) throw new HttpError(403, "not_at_same_event");
  await sql`delete from uwb_tokens where updated_at < now() - interval '10 minutes'`;
  await sql`
    insert into uwb_tokens (user_id, peer_id, lure_id, token, updated_at)
    values (${me.id}, ${otherId}, ${lure.id}, ${token}, now())
    on conflict (user_id, peer_id) do update set lure_id = excluded.lure_id, token = excluded.token, updated_at = now()`;
  return { ok: true, peer: await peerUwbToken(me.id, otherId, lure.id) };
}

/** Their token for me (null until they open Find on me with a UWB phone). */
export async function getUwbToken(me: UserRow, otherId: string) {
  const lure = await sharedLure(me.id, otherId);
  if (!lure) throw new HttpError(403, "not_at_same_event");
  return { peer: await peerUwbToken(me.id, otherId, lure.id) };
}

/** I left Find (or my phone can't do UWB after all): withdraw my token for them. */
export async function deleteUwbToken(me: UserRow, otherId: string) {
  await sql`delete from uwb_tokens where user_id = ${me.id} and peer_id = ${otherId}`;
  return { ok: true };
}

async function peerUwbToken(meId: string, otherId: string, lureId: string) {
  const [row] = await sql<{ token: string; age_s: number }[]>`
    select token, extract(epoch from now() - updated_at)::int as age_s
      from uwb_tokens where user_id = ${otherId} and peer_id = ${meId} and lure_id = ${lureId}
       and updated_at > now() - make_interval(secs => ${UWB_FRESH_S})`;
  return row ? { token: row.token, ageS: row.age_s } : null;
}

/** Who is trying to find me with UWB right now: their token for me, only for a live event we
 *  are both checked in to. The app answers these automatically while it's open, so the
 *  person being found doesn't have to open Find (they see a small "finding you" pill). */
export async function incomingUwb(me: UserRow) {
  const rows = await sql<{ id: string; name: string; token: string; age_s: number }[]>`
    select u.id, u.name, t.token, extract(epoch from now() - t.updated_at)::int as age_s
      from uwb_tokens t
      join users u on u.id = t.user_id
      join lures l on l.id = t.lure_id
     where t.peer_id = ${me.id}
       and t.updated_at > now() - make_interval(secs => ${UWB_FRESH_S})
       and l.ends_at > now() and l.starts_at < now() + interval '30 minutes'
       and exists (select 1 from checkins k where k.lure_id = l.id and k.user_id = ${me.id})
       and exists (select 1 from checkins k where k.lure_id = l.id and k.user_id = t.user_id)
     order by t.updated_at desc limit 3`;
  return rows.map((r) => ({ id: r.id, name: firstName(r.name), token: r.token, ageS: r.age_s }));
}
