// Bump photos: after a bump both phones get 20 seconds to snap one. Not taking it changes
// nothing. Taking it (1) stores it on the connection, (2) makes that connection a "warm"
// bridge for intros, and (3) at a creator event, texts both people their member perk (20% off).
import { OFFER_PERK } from "@viberater/shared";
import { sql, type UserRow } from "./db";
import { firstName, HttpError } from "./http";
import { pairToken } from "./pepper";
import { r2Configured, r2Delete, r2Put } from "./r2";
import { randomBytes } from "node:crypto";
import { emit } from "./realtime";
import { sendSms } from "./sms";

/** Seconds after the bump the upload is still accepted (20s on screen + retries). */
const WINDOW_S = 180;
const MAX_B64 = 1_400_000;

const pair = (a: string, b: string) => (a < b ? [a, b] : [b, a]);

export function edgePhotoSig(a: string, b: string, v: number): string {
  const [lo, hi] = pair(a, b);
  return pairToken("edgephoto", lo, `${hi}:${v}`).slice(0, 20);
}

/** Relative URL (the app prefixes its API base); absolute when `absolute` (for texts). */
export function edgePhotoUrl(a: string, b: string, v: number, absolute = false): string | null {
  if (!v) return null;
  const [lo, hi] = pair(a, b);
  const path = `/api/edge-photo/${lo}/${hi}?v=${v}&s=${edgePhotoSig(lo, hi, v)}`;
  return absolute ? `${(process.env.PUBLIC_URL ?? "http://localhost:3000").replace(/\/$/, "")}${path}` : path;
}

export interface PhotoEdge { other: string; v: number; at: Date; lureTitle: string | null }

/** My connections that have a bump photo, keyed by the other person. */
export async function photoEdges(meId: string, others?: string[]): Promise<Map<string, PhotoEdge>> {
  const rows = await sql<PhotoEdge[]>`
    select case when e.a = ${meId} then e.b else e.a end as other, e.photo_v as v, e.photo_at as at, l.title as "lureTitle"
      from edges e left join lures l on l.id = e.photo_lure_id
     where (e.a = ${meId} or e.b = ${meId}) and e.photo_v > 0
       ${others ? sql`and (case when e.a = ${meId} then e.b else e.a end) = any(${others})` : sql``}`;
  return new Map(rows.map((r) => [r.other, r]));
}

export async function saveBumpPhoto(me: UserRow, partnerId: string, jpegB64: string) {
  if (jpegB64.length > MAX_B64) throw new HttpError(413, "photo_too_big");
  const [recent] = await sql<{ id: string }[]>`
    select id from bumps
     where ((user_id = ${me.id} and paired_with = ${partnerId}) or (user_id = ${partnerId} and paired_with = ${me.id}))
       and server_ts > now() - make_interval(secs => ${WINDOW_S})
     limit 1`;
  if (!recent) throw new HttpError(403, "photo_window_closed");

  // The event you're both checked into right now, if any.
  const [lure] = await sql<{ id: string; title: string; perk_title: string | null; perk_url: string | null; creator: string }[]>`
    select l.id, l.title, l.perk_title, l.perk_url, c.name as creator
      from lures l join users c on c.id = l.creator_id
     where l.ends_at > now() and l.starts_at < now() + interval '30 minutes'
       and exists (select 1 from checkins k where k.lure_id = l.id and k.user_id = ${me.id})
       and exists (select 1 from checkins k where k.lure_id = l.id and k.user_id = ${partnerId})
     order by l.starts_at desc limit 1`;

  const bytes = Buffer.from(jpegB64, "base64");
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) throw new HttpError(400, "not_jpeg");
  const [lo, hi] = pair(me.id, partnerId);
  const [prev] = await sql<{ photo_key: string | null; photo_lure_id: string | null }[]>`
    select photo_key, photo_lure_id from edges where least(a, b) = ${lo} and greatest(a, b) = ${hi}`;
  if (!prev) throw new HttpError(404, "not_connected");
  // R2 when configured (Postgres keeps only the key), else the bytes stay in Postgres.
  const key = r2Configured() ? `bump/${lo}_${hi}/${randomBytes(8).toString("hex")}.jpg` : null;
  if (key) await r2Put(key, bytes);
  const [edge] = await sql<{ photo_v: number }[]>`
    update edges set photo_jpeg = ${key ? null : bytes}, photo_key = ${key}, photo_v = photo_v + 1, photo_at = now(),
           photo_lure_id = ${lure?.id ?? null}
     where least(a, b) = ${lo} and greatest(a, b) = ${hi}
     returning photo_v`;
  if (prev.photo_key && prev.photo_key !== key) void r2Delete(prev.photo_key).catch(() => {});

  const [partner] = await sql<{ id: string; name: string; phone: string | null }[]>`select id, name, phone from users where id = ${partnerId}`;
  let perk: { title: string; url: string | null; creator: string; event: string } | null = null;
  // The member perk (20% off) unlocks on check-in; the photo is the bonus moment: a warm
  // intro + a text reminding both of you the perk is yours. One text per pair per event.
  if (lure?.perk_title) {
    const title = lure.perk_title === OFFER_PERK ? `20% off at ${lure.title}` : lure.perk_title;
    perk = { title, url: lure.perk_url, creator: firstName(lure.creator), event: lure.title };
    const firstPhotoHere = prev.photo_lure_id !== lure.id;
    for (const [who, other] of [[me, partner], [partner, me]] as const) {
      await sql`insert into perk_claims (lure_id, user_id) values (${lure.id}, ${who.id}) on conflict do nothing`;
      if (!firstPhotoHere || !who.phone) continue;
      await sendSms(
        who.phone,
        `📸 You + ${firstName(other.name)} at ${lure.title}! Saved as your warm intro. ` +
          `Your Vibe-Rater member perk: ${title} 🎟️${perk.url ? ` → ${perk.url}` : ""}`,
      ).catch(() => {});
    }
  }
  await emit("edge", { a: me.id, aName: firstName(me.name), b: partnerId, bName: firstName(partner.name), source: "photo" }, [me.id, partnerId]);
  return { photoUrl: edgePhotoUrl(me.id, partnerId, edge.photo_v), perk };
}
