// Two-phone stage demo (Find My Vibe-Rater + bump), ready in one call.
//   Phone 1 = the presenter (vaibhav), phone 2 = Liam (seed person with the scripted overlap:
//   Perfect Days, Dune, Toronto Run Collective). Both are fans of Maya (STAN_CREATOR).
// ensureDemoReady():
//   1. a live, unpinned Maya event that lasts until midnight Toronto time (no fan texts: inserted
//      directly, unlike createEvent), reused if it already exists;
//   2. both people checked in (Find needs both at the same live event, bumps pair at it);
//   3. reset (optional): forget everything between the two (edge, bumps, photos, beacons, UWB
//      tokens, intros, nudges), so the bump is a brand-new match and the photo window opens again.
//   Liam is made visible on the projector graph so the new edge shows up live.
import { OFFER_PERK } from "@viberater/shared";
import { sql } from "./db";
import { HttpError } from "./http";

export const DEMO_EVENT_TITLE = "HackAI x Stan meetup";
export const DEMO_PRESENTER = process.env.DEMO_PRESENTER ?? "vaibhav";
export const DEMO_PARTNER = process.env.DEMO_PARTNER ?? "liam";
const DEMO_CREATOR = process.env.STAN_CREATOR ?? "maya";

type Who = { id: string; username: string; name: string };

async function byUsername(u: string): Promise<Who> {
  const [row] = await sql<Who[]>`select id, username, name from users where username = ${u}`;
  if (!row) throw new HttpError(404, `no_user:${u}`);
  return row;
}

export async function ensureDemoEvent(): Promise<{ id: string; title: string; endsAt: Date; created: boolean }> {
  const creator = await byUsername(DEMO_CREATOR);
  // The event stays Maya's; the presenter co-hosts it, so their creator view runs it
  // (Pod time, End, live stats) on stage.
  const cohost = await byUsername(DEMO_PRESENTER).catch(() => null);
  const [live] = await sql<{ id: string; title: string; ends_at: Date }[]>`
    select id, title, ends_at from lures
     where creator_id = ${creator.id} and title = ${DEMO_EVENT_TITLE}
       and starts_at <= now() and ends_at > now() + interval '30 minutes'
     order by created_at desc limit 1`;
  if (live) {
    if (cohost) await sql`update lures set cohost_id = ${cohost.id} where id = ${live.id}`;
    return { id: live.id, title: live.title, endsAt: live.ends_at, created: false };
  }
  const [row] = await sql<{ id: string; title: string; ends_at: Date }[]>`
    insert into lures (creator_id, cohost_id, title, place, lat, lng, radius_m, starts_at, ends_at, perk_title, perk_url)
    values (${creator.id}, ${cohost?.id ?? null}, ${DEMO_EVENT_TITLE}, 'HackAI, Toronto', null, null, 1500,
            now() - interval '5 minutes',
            greatest(now() + interval '2 hours',
                     ((now() at time zone 'America/Toronto')::date + 1)::timestamp at time zone 'America/Toronto'),
            ${OFFER_PERK}, null)
    returning id, title, ends_at`;
  return { id: row.id, title: row.title, endsAt: row.ends_at, created: true };
}

export async function resetPair(a: string, b: string): Promise<void> {
  await sql.begin(async (tx) => {
    // Never delete a connection that has a bump photo: those are real moments (and on the
    // projector). Bumping again on an existing connection still works, photo flow included.
    await tx`delete from edges where ((a = ${a} and b = ${b}) or (a = ${b} and b = ${a}))
              and photo_key is null and photo_jpeg is null`;
    await tx`update bumps set paired_with = null, paired_bump = null
              where (user_id = ${a} and paired_with = ${b}) or (user_id = ${b} and paired_with = ${a})`;
    await tx`delete from beacons where (from_user = ${a} and to_user = ${b}) or (from_user = ${b} and to_user = ${a})`;
    await tx`delete from uwb_tokens where (user_id = ${a} and peer_id = ${b}) or (user_id = ${b} and peer_id = ${a})`;
    await tx`delete from bump_standins where user_id in (${a}, ${b})`;
    await tx`delete from dev_walkers where user_id in (${a}, ${b})`;
    await tx`delete from lure_nudges where (user_id = ${a} and other_id = ${b}) or (user_id = ${b} and other_id = ${a})`;
    await tx`delete from intros where (requester = ${a} and target = ${b}) or (requester = ${b} and target = ${a})`;
  });
}

/** Everyone who can be "phone 2" on stage: Liam (demo sign-in) plus real demo accounts (Aarav). */
const DEMO_PARTNERS = (process.env.DEMO_PARTNERS ?? `${DEMO_PARTNER},aarav`)
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

export async function ensureDemoReady(opts: { reset?: boolean } = {}) {
  const me = await byUsername(DEMO_PRESENTER);
  const partners = (
    await Promise.all(DEMO_PARTNERS.map((u) => byUsername(u).catch(() => null)))
  ).filter((p): p is Who => p !== null);
  const event = await ensureDemoEvent();
  const out: { username: string; name: string; connected: boolean }[] = [];
  for (const p of partners) {
    if (opts.reset) await resetPair(me.id, p.id);
    await sql`insert into checkins (user_id, lure_id) values (${me.id}, ${event.id}), (${p.id}, ${event.id})
              on conflict do nothing`;
    await sql`update users set stage_hidden = false where id = ${p.id} and stage_hidden`;
    const [{ connected }] = await sql<{ connected: boolean }[]>`
      select exists (select 1 from edges where (a = ${me.id} and b = ${p.id}) or (a = ${p.id} and b = ${me.id})) as connected`;
    out.push({ username: p.username, name: p.name, connected });
  }
  return { event, presenter: me.username, partners: out };
}
