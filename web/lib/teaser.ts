// Download hook for Stan leads. The Vibe Pass form asks one optional question ("your #1
// artist or creator right now?"). We turn the answer into the SAME peppered hash the app
// would upload for that artist (so it matches people who really have them) plus a couple of
// interest slugs, never storing the raw text, and tease: "6 people in Maya's crew are into
// Fred again.. too, 2 of them are going to Vibe Night". The lead also gets a numbered ticket
// to the creator's next event, which lives in the app.
import { artistKey, clientHash, entityId, interestLabel, isInterestSlug } from "@viberater/shared";
import { sql } from "./db";
import { firstName } from "./http";
import { extractInterests } from "./llm";
import { pairToken, pepper } from "./pepper";

export interface Signals { label: string; hash: string; slugs: string[] }

/** Answer -> artist hash + up to 2 interest slugs (LLM, with a 6s cap). */
export async function answerSignals(answer: string): Promise<Signals | null> {
  const label = answer.replace(/\s+/g, " ").trim().slice(0, 40);
  if (label.length < 2) return null;
  const hash = pepper(clientHash(entityId.spotifyArtist(artistKey(label))));
  let slugs: string[] = [];
  try {
    const picks = await Promise.race([
      extractInterests({ artists: [{ name: label }], channels: [] }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 6000)),
    ]);
    slugs = picks.filter((p) => p.weight >= 2 && isInterestSlug(p.slug)).sort((a, b) => b.weight - a.weight).slice(0, 2).map((p) => p.slug);
  } catch {
    // no interests: the exact-artist match still works
  }
  return { label, hash, slugs };
}

/** Give a brand-new lead (no vibe yet) these signals so matching works before they sync. */
export async function applySignals(userId: string, s: Signals) {
  await sql`
    update users set
      entity_hashes = array(select distinct unnest(entity_hashes || ${[s.hash]}::text[])),
      tags = array(select distinct unnest(tags || ${s.slugs}::text[]))
    where id = ${userId} and vibe is null`;
}

// The typed answer is NOT stored; we keep it in memory for a day so the follow-up text and
// the teaser page can say "Fred again.." (after a server restart they fall back to interests).
// Process-wide (globalThis): in a production build the webhook route and the /get page each
// get their own copy of this module, so a module-level Map wouldn't be shared.
const g = globalThis as unknown as { vrTeaserLabels?: Map<string, { label: string; until: number }> };
const labels = (g.vrTeaserLabels ??= new Map<string, { label: string; until: number }>());
export function rememberLabel(userId: string, label: string) {
  labels.set(userId, { label, until: Date.now() + 86_400_000 });
}
function labelFor(userId: string): string | null {
  const l = labels.get(userId);
  return l && l.until > Date.now() ? l.label : null;
}

/** A numbered ticket to the creator's next (or live) event. Idempotent. */
export async function ensureTicket(userId: string, creatorId: string) {
  const [lure] = await sql<{ id: string; title: string; starts_at: Date }[]>`
    select id, title, starts_at from lures where creator_id = ${creatorId} and ends_at > now()
     order by starts_at asc limit 1`;
  if (!lure) return null;
  const [t] = await sql<{ code: number }[]>`
    insert into tickets (lure_id, user_id, code)
    values (${lure.id}, ${userId}, (select coalesce(max(code), 0) + 1 from tickets where lure_id = ${lure.id}))
    on conflict (lure_id, user_id) do update set lure_id = excluded.lure_id
    returning code`;
  return { lureId: lure.id, title: lure.title, code: t.code, startsAt: lure.starts_at };
}

export interface Teaser {
  creator: string;
  fans: number;
  label: string | null;
  /** Fans who share the exact artist/creator. */
  sameItem: number;
  /** Fans who share one of the interests. */
  sameVibe: number;
  topic: string | null;
  going: number;
  event: string | null;
  ticket: { code: number; title: string } | null;
  people: { initial: string; tiny: string | null; why: string; going: boolean }[];
}

/** What a lead's link page and welcome text say. Computed live; aggregates + blurred cards only. */
export async function teaserFor(userId: string): Promise<Teaser | null> {
  const [me] = await sql<{ id: string; creator_id: string | null; entity_hashes: string[]; tags: string[] }[]>`
    select id, creator_id, entity_hashes, tags from users where id = ${userId}`;
  if (!me?.creator_id) return null;
  const [creator] = await sql<{ name: string }[]>`select name from users where id = ${me.creator_id}`;
  const [lure] = await sql<{ id: string; title: string }[]>`
    select id, title from lures where creator_id = ${me.creator_id} and ends_at > now() order by starts_at asc limit 1`;
  const [ticket] = lure
    ? await sql<{ code: number }[]>`select code from tickets where lure_id = ${lure.id} and user_id = ${userId}`
    : [];
  const rows = await sql<{
    id: string; name: string; avatar_tiny: string | null; item: boolean; vibe: string[]; going: boolean;
  }[]>`
    with fans as (
      select u.* from users u
       where u.id <> ${userId} and u.id <> ${me.creator_id} and not u.is_creator
         and (u.creator_id = ${me.creator_id}
              or exists (select 1 from edges e where (e.a = u.id and e.b = ${me.creator_id}) or (e.b = u.id and e.a = ${me.creator_id})))
    )
    select f.id, f.name, f.avatar_tiny,
           (f.entity_hashes && ${me.entity_hashes}::text[]) as item,
           array(select t from unnest(f.tags) t where t = any(${me.tags}::text[])) as vibe,
           ${lure ? sql`(exists (select 1 from tickets k where k.lure_id = ${lure.id} and k.user_id = f.id)
             or exists (select 1 from checkins k where k.lure_id = ${lure.id} and k.user_id = f.id))` : sql`false`} as going
      from fans f`;
  const label = labelFor(userId);
  const topicSlug = me.tags.find((t) => rows.some((r) => r.vibe.includes(t))) ?? me.tags[0] ?? null;
  const topic = topicSlug && isInterestSlug(topicSlug) ? interestLabel(topicSlug).toLowerCase() : null;
  const sameItem = rows.filter((r) => r.item).length;
  const matching = rows.filter((r) => r.item || r.vibe.length > 0);
  const people = matching
    .sort((a, b) => Number(b.item) - Number(a.item) || Number(b.going) - Number(a.going) || b.vibe.length - a.vibe.length)
    .slice(0, 6)
    .map((r) => ({
      initial: firstName(r.name).slice(0, 1).toUpperCase(),
      tiny: r.avatar_tiny,
      why: r.item && label ? `into ${label}` : r.vibe[0] && isInterestSlug(r.vibe[0]) ? `into ${interestLabel(r.vibe[0]).toLowerCase()}` : "same energy",
      going: r.going,
    }));
  return {
    creator: firstName(creator?.name ?? "the creator"),
    fans: rows.length,
    label,
    sameItem,
    sameVibe: matching.length,
    topic,
    going: matching.filter((r) => r.going).length,
    event: lure?.title ?? null,
    ticket: ticket && lure ? { code: ticket.code, title: lure.title } : null,
    people,
  };
}

/** The hook line used in texts. */
export function hookLine(t: Teaser): string {
  const crew = `${t.creator}'s crew`;
  const going = t.event && t.going > 0 ? `, and ${t.going} of them ${t.going === 1 ? "is" : "are"} going to ${t.event}` : "";
  if (t.label && t.sameItem > 0) return `${t.sameItem} ${t.sameItem === 1 ? "person" : "people"} in ${crew} ${t.sameItem === 1 ? "is" : "are"} into ${t.label} too${going} 👀`;
  if (t.topic && t.sameVibe > 0) return `${t.sameVibe} ${t.sameVibe === 1 ? "person" : "people"} in ${crew} ${t.sameVibe === 1 ? "is" : "are"} into ${t.topic} like you${going} 👀`;
  return `${t.fans} people are already in ${crew}${t.event ? ` and ${t.event} is coming up` : ""} 👀`;
}

/** Personal, signed link to the teaser page (no secrets in it, just who it's for). */
export function teaserToken(userId: string): string {
  return `${userId}.${pairToken("teaser", userId, "get").slice(0, 16)}`;
}
export function readTeaserToken(t: string | undefined): string | null {
  if (!t) return null;
  const [id, sig] = t.split(".");
  if (!id || !/^[0-9a-f-]{36}$/i.test(id) || sig !== pairToken("teaser", id, "get").slice(0, 16)) return null;
  return id;
}
