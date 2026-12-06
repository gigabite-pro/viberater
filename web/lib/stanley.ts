// Stanley integration: give an AI assistant (Stan's "Stanley", Claude, ChatGPT, anything that
// speaks MCP or HTTP) a creator's audience vibes and grounded content ideas.
//
// PRIVACY RULES (see CONTEXT.md "Stanley"):
// - Output is aggregates only: counts and shares over a creator's fans. Never a fan's id, name,
//   username, phone, email, tags, vibe vector or item hashes.
// - Any interest slice held by fewer than MIN_SLICE fans is withheld, and audiences under
//   MIN_AUDIENCE return no breakdown at all.
// - Auth is a per-creator key (vrk_…) derived with the server pepper: no shared global secret.
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { INTERESTS, interestLabel, isInterestSlug, type InterestCategory } from "@viberater/shared";
import { audienceDNA, audienceStats, MIN_AUDIENCE, type AudienceStats, type ProductIdea } from "@/lib/audience";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/http";
import { llmAvailable, structured } from "@/lib/llm";
import { pairToken } from "@/lib/pepper";

/** Smallest group we ever describe. */
export const MIN_SLICE = 3;

// ------------------------------------------------------------------ keys

const UUID = /^([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})$/;
const keyVersion = () => process.env.STANLEY_KEY_VERSION || "1"; // bump to revoke every key at once
const hex = (id: string) => id.replace(/-/g, "").toLowerCase();
const unhex = (h: string) => {
  const m = UUID.exec(h);
  return m ? `${m[1]}-${m[2]}-${m[3]}-${m[4]}-${m[5]}` : null;
};
const sameString = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** The creator's personal API key for Stanley / any AI assistant. Stateless (HMAC with the pepper). */
export function stanleyKey(creatorId: string): string {
  return `vrk_${hex(creatorId)}_${pairToken(`stanley-key-v${keyVersion()}`, creatorId, "api")}`;
}

/** Returns the creator id for a valid key of an existing creator, else null. */
export async function creatorForKey(key: string | null | undefined): Promise<string | null> {
  const m = /^vrk_([0-9a-f]{32})_([0-9a-f]{32})$/.exec((key ?? "").trim());
  if (!m) return null;
  const id = unhex(m[1]!);
  if (!id || !sameString(stanleyKey(id), `vrk_${m[1]}_${m[2]}`)) return null;
  const [row] = await sql<{ id: string }[]>`select id from users where id = ${id} and is_creator`;
  return row?.id ?? null;
}

/** Key from `Authorization: Bearer vrk_…` or `X-API-Key: vrk_…` (never from the query string). */
export function keyFromHeaders(req: Request): string | null {
  const auth = req.headers.get("authorization");
  const bearer = auth && /^Bearer\s+(\S+)$/i.exec(auth.trim());
  return bearer ? bearer[1]! : req.headers.get("x-api-key");
}

/**
 * Read-only, expiring link to the plain-text briefing, for assistants that can open a URL
 * but can't send headers (paste it into a chat). Default 7 days.
 */
export function briefingToken(creatorId: string, days = 7): string {
  const exp = Math.floor(Date.now() / 1000 + days * 86_400).toString(36);
  return `${hex(creatorId)}.${exp}.${pairToken(`stanley-brief-v${keyVersion()}`, creatorId, exp).slice(0, 24)}`;
}

export function creatorForBriefingToken(token: string | null | undefined): string | null {
  const m = /^([0-9a-f]{32})\.([0-9a-z]{1,10})\.([0-9a-f]{24})$/.exec((token ?? "").trim());
  if (!m) return null;
  const id = unhex(m[1]!);
  if (!id || parseInt(m[2]!, 36) * 1000 < Date.now()) return null;
  const want = pairToken(`stanley-brief-v${keyVersion()}`, id, m[2]!).slice(0, 24);
  return sameString(want, m[3]!) ? id : null;
}

// Small in-memory limiter per creator so a looping agent can't hammer the DB / LLM.
const g = globalThis as unknown as {
  vrStanleyHits?: Map<string, number[]>;
  vrStanleyIdeas?: Map<string, { at: number; ttl: number; ideas: Promise<ContentIdeas | null> }>;
};
const hits: Map<string, number[]> = (g.vrStanleyHits ??= new Map());
export function rateLimited(creatorId: string, perMinute = 60): boolean {
  const now = Date.now();
  const recent = (hits.get(creatorId) ?? []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(creatorId, recent);
  return recent.length > perMinute;
}

/** Route guard: the creator behind the request's key, or 401 / 429. */
export async function requireStanleyCreator(req: Request): Promise<string> {
  const id = await creatorForKey(keyFromHeaders(req));
  if (!id) throw new HttpError(401, "bad_or_missing_key");
  if (rateLimited(id)) throw new HttpError(429, "slow_down");
  return id;
}

/** Public base URL for links we hand out (tunnel in the demo). */
export function publicBase(req?: Request): string {
  return (process.env.PUBLIC_URL?.replace(/\/$/, "") || (req ? new URL(req.url).origin : "http://localhost:3000"));
}

// ------------------------------------------------------------------ audience vibes

export interface InterestSlice {
  slug: string;
  label: string;
  category: InterestCategory;
  fans: number;
  share: number; // of fans with synced vibes, 0..1
  appWideShare: number; // same share across all Vibe-Rater users, 0..1
  lift: number; // share / appWideShare
}

export interface TrendingInterest {
  label: string;
  newFans: number;
  newShare: number; // among the newest cohort
  earlierShare: number; // among everyone before them
}

export interface EventSummary {
  title: string;
  status: "upcoming" | "live" | "ended";
  startsAt: string;
  place: string | null;
  tickets: number;
  checkIns: number;
  bumpPhotos: number;
  perkUnlocks: number;
  podRounds: number;
  perk: string | null;
}

export interface AudienceVibes {
  creator: { name: string; username: string };
  generatedAt: string;
  privacy: string;
  fans: { total: number; withVibes: number; joinedLast7Days: number; joinedLast30Days: number; appUsers: number };
  enoughData: boolean;
  topInterests: InterestSlice[];
  surprisingOverlaps: (InterestSlice & { alsoInto: { label: string; share: number } | null })[];
  categoryMix: Record<InterestCategory, number>; // share of fans' interest picks per category
  trending: { cohort: string; cohortFans: number; interests: TrendingInterest[] } | null;
  events: {
    total: number;
    totals: { tickets: number; checkIns: number; uniqueAttendees: number; bumpPhotos: number; perkUnlocks: number };
    attendeeTopInterests: { label: string; share: number }[];
    recent: EventSummary[];
  };
}

const catOf = (slug: string) => INTERESTS.find((i) => i.slug === slug)?.category ?? "content";
const round = (x: number, d = 3) => Math.round(x * 10 ** d) / 10 ** d;

// fans_of() plus when each fan joined this creator (their sign-up via the creator, or the edge to them).
const fansJoined = (creatorId: string) => sql`
  select u.tags,
         least(case when u.creator_id = ${creatorId} then u.created_at end,
               (select min(e.created_at) from edges e
                 where (e.a = ${creatorId} and e.b = u.id) or (e.b = ${creatorId} and e.a = u.id))) as joined
    from fans_of(${creatorId}) ff join users u on u.id = ff.id
   where u.id <> ${creatorId}`;

async function growthAndTrending(creatorId: string): Promise<{
  d7: number;
  d30: number;
  trending: AudienceVibes["trending"];
}> {
  const [g7] = await sql<{ d7: number; d30: number; tagged: number; tagged7: number }[]>`
    with j as (${fansJoined(creatorId)})
    select count(*) filter (where joined > now() - interval '7 days')::int as d7,
           count(*) filter (where joined > now() - interval '30 days')::int as d30,
           count(*) filter (where cardinality(tags) > 0)::int as tagged,
           count(*) filter (where cardinality(tags) > 0 and joined > now() - interval '7 days')::int as tagged7
      from j`;
  const tagged = g7?.tagged ?? 0;
  if (tagged < 2 * MIN_SLICE) return { d7: g7?.d7 ?? 0, d30: g7?.d30 ?? 0, trending: null };

  // "New" = joined in the last 7 days, unless that's most of the audience (a brand-new creator):
  // then the newest third. Both sides need MIN_SLICE fans so no one is singled out.
  const byWeek = g7!.tagged7 >= MIN_SLICE && tagged - g7!.tagged7 >= MIN_SLICE && g7!.tagged7 <= tagged / 2;
  const cohortN = byWeek ? g7!.tagged7 : Math.max(MIN_SLICE, Math.floor(tagged / 3));
  const rows = await sql<{ t: string; recent: number; earlier: number }[]>`
    with j as (${fansJoined(creatorId)}),
         r as (select tags, row_number() over (order by joined desc nulls last) as rn from j where cardinality(tags) > 0)
    select t, count(*) filter (where rn <= ${cohortN})::int as recent,
              count(*) filter (where rn > ${cohortN})::int as earlier
      from r, unnest(r.tags) t group by t`;
  const earlierN = tagged - cohortN;
  const interests = rows
    .filter((r) => isInterestSlug(r.t) && r.recent >= MIN_SLICE)
    .map((r) => ({
      label: interestLabel(r.t),
      newFans: r.recent,
      newShare: round(r.recent / cohortN),
      earlierShare: round(r.earlier / Math.max(1, earlierN)),
    }))
    .filter((r) => r.newShare - r.earlierShare >= 0.1)
    .sort((a, b) => b.newShare - b.earlierShare - (a.newShare - a.earlierShare))
    .slice(0, 3);
  return {
    d7: g7!.d7,
    d30: g7!.d30,
    trending: {
      cohort: byWeek ? "fans who joined in the last 7 days" : `newest ${cohortN} fans`,
      cohortFans: cohortN,
      interests,
    },
  };
}

async function eventStats(creatorId: string): Promise<AudienceVibes["events"]> {
  const recent = await sql<
    { title: string; starts_at: Date; ends_at: Date; place: string | null; perk_title: string | null; tickets: number; checkins: number; photos: number; claims: number; rounds: number }[]
  >`
    select l.title, l.starts_at, l.ends_at, l.place, l.perk_title,
           (select count(*)::int from tickets t where t.lure_id = l.id) as tickets,
           (select count(*)::int from checkins k where k.lure_id = l.id) as checkins,
           (select count(*)::int from edges e where e.photo_lure_id = l.id) as photos,
           (select count(*)::int from perk_claims p where p.lure_id = l.id) as claims,
           (select count(distinct round)::int from pods p where p.lure_id = l.id) as rounds
      from lures l where l.creator_id = ${creatorId}
     order by l.starts_at desc limit 5`;
  const [tot] = await sql<{ n: number; tickets: number; checkins: number; uniq: number; photos: number; claims: number }[]>`
    with l as (select id from lures where creator_id = ${creatorId})
    select (select count(*)::int from l) as n,
           (select count(*)::int from tickets where lure_id in (select id from l)) as tickets,
           (select count(*)::int from checkins where lure_id in (select id from l)) as checkins,
           (select count(distinct user_id)::int from checkins where lure_id in (select id from l)) as uniq,
           (select count(*)::int from edges where photo_lure_id in (select id from l)) as photos,
           (select count(*)::int from perk_claims where lure_id in (select id from l)) as claims`;
  // What the people who actually show up are into (distinct attendees, aggregate only).
  const att = await sql<{ t: string; n: number; total: number }[]>`
    with a as (select distinct u.id, u.tags from checkins k join lures l on l.id = k.lure_id
                 join users u on u.id = k.user_id
                where l.creator_id = ${creatorId} and u.id <> ${creatorId} and cardinality(u.tags) > 0)
    select t, count(*)::int as n, (select count(*)::int from a) as total from a, unnest(a.tags) t
     group by t order by n desc limit 12`;
  const attTotal = att[0]?.total ?? 0;
  const now = Date.now();
  return {
    total: tot?.n ?? 0,
    totals: {
      tickets: tot?.tickets ?? 0,
      checkIns: tot?.checkins ?? 0,
      uniqueAttendees: tot?.uniq ?? 0,
      bumpPhotos: tot?.photos ?? 0,
      perkUnlocks: tot?.claims ?? 0,
    },
    attendeeTopInterests:
      attTotal >= MIN_SLICE
        ? att
            .filter((r) => isInterestSlug(r.t) && r.n >= MIN_SLICE)
            .slice(0, 5)
            .map((r) => ({ label: interestLabel(r.t), share: round(r.n / attTotal) }))
        : [],
    recent: recent.map((l) => ({
      title: l.title,
      status: l.starts_at.getTime() > now ? "upcoming" : l.ends_at.getTime() > now ? "live" : "ended",
      startsAt: l.starts_at.toISOString(),
      place: l.place,
      tickets: l.tickets,
      checkIns: l.checkins,
      bumpPhotos: l.photos,
      perkUnlocks: l.claims,
      podRounds: l.rounds,
      perk: l.perk_title,
    })),
  };
}

const PRIVACY_NOTE =
  "Aggregates only. No individual fan, name, phone, email, username or item is ever included; " +
  `groups smaller than ${MIN_SLICE} fans are withheld.`;

function slices(stats: AudienceStats) {
  const toSlice = (s: AudienceStats["top"][number]): InterestSlice => ({
    slug: s.slug,
    label: s.label,
    category: catOf(s.slug),
    fans: s.fans,
    share: round(s.share),
    appWideShare: round(s.baseShare),
    lift: round(s.share / Math.max(0.01, s.baseShare), 2),
  });
  const top = stats.top.filter((s) => s.fans >= MIN_SLICE).map(toSlice);
  const overlaps = stats.overlaps
    .filter((o) => o.fans >= MIN_SLICE)
    .map((o) => ({
      ...toSlice(o),
      lift: round(o.lift, 2),
      alsoInto: o.pairedWith ? { label: o.pairedWith.label, share: round(o.pairedWith.share) } : null,
    }));
  return { top, overlaps };
}

export async function audienceVibes(creatorId: string): Promise<AudienceVibes | null> {
  const [creator] = await sql<{ name: string; username: string }[]>`
    select name, username from users where id = ${creatorId} and is_creator`;
  if (!creator) return null;
  const [stats, growth, events, mix] = await Promise.all([
    audienceStats(creatorId),
    growthAndTrending(creatorId),
    eventStats(creatorId),
    sql<{ t: string; n: number }[]>`
      select t, count(*)::int as n from fans_of(${creatorId}) ff join users u on u.id = ff.id, unnest(u.tags) t
       where u.id <> ${creatorId} group by t`,
  ]);
  if (!stats) return null;
  const enough = stats.taggedFans >= MIN_AUDIENCE && stats.top.length > 0;
  const { top, overlaps } = enough ? slices(stats) : { top: [], overlaps: [] };
  const picks = mix.filter((r) => isInterestSlug(r.t));
  const totalPicks = Math.max(1, picks.reduce((a, r) => a + r.n, 0));
  const categoryMix = { music: 0, content: 0, irl: 0 } as Record<InterestCategory, number>;
  if (enough) for (const r of picks) categoryMix[catOf(r.t)] += r.n / totalPicks;
  for (const k of Object.keys(categoryMix) as InterestCategory[]) categoryMix[k] = round(categoryMix[k]);
  return {
    creator,
    generatedAt: new Date().toISOString(),
    privacy: PRIVACY_NOTE,
    fans: {
      total: stats.fans,
      withVibes: stats.taggedFans,
      joinedLast7Days: growth.d7,
      joinedLast30Days: growth.d30,
      appUsers: stats.baseUsers,
    },
    enoughData: enough,
    topInterests: top,
    surprisingOverlaps: overlaps,
    categoryMix,
    trending: enough ? growth.trending : null,
    events,
  };
}

// ------------------------------------------------------------------ content ideas

export const CONTENT_FORMATS = [
  "Short video (Reel/TikTok)",
  "Carousel post",
  "YouTube video",
  "Livestream",
  "Newsletter",
  "Story poll",
  "IRL event",
  "Collab",
] as const;

export interface ContentIdea {
  format: string;
  hook: string; // title / first line
  why: string; // cites the numbers
  audience: string; // the slice it targets, in words
  audienceShare: number | null; // share of fans in that slice, 0..1
  stanTieIn: string; // how it sells or grows on Stan
}

export interface ContentIdeas {
  creator: { name: string; username: string };
  generatedAt: string;
  ideasFrom: "llm" | "template";
  contentIdeas: ContentIdea[];
  productIdeas: ProductIdea[];
  basedOn: { fans: number; withVibes: number; topInterests: string[] };
}

interface Slice {
  id: string;
  label: string;
  share: number | null;
  note: string;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function audienceSlices(v: AudienceVibes): Slice[] {
  const out: Slice[] = [{ id: "all", label: `All ${v.fans.total} fans`, share: 1, note: "everyone" }];
  for (const t of v.topInterests.slice(0, 6))
    out.push({ id: `top:${t.slug}`, label: `Fans into ${t.label.toLowerCase()}`, share: t.share, note: `${pct(t.share)} of fans vs ${pct(t.appWideShare)} app-wide` });
  for (const o of v.surprisingOverlaps)
    out.push({
      id: `overlap:${o.slug}`,
      label: `Fans into ${o.label.toLowerCase()}`,
      share: o.share,
      note: `${o.lift.toFixed(1)}x more common than app-wide (${pct(o.share)} vs ${pct(o.appWideShare)})` +
        (o.alsoInto ? `; ${pct(o.alsoInto.share)} of them also into ${o.alsoInto.label.toLowerCase()}` : ""),
    });
  for (const t of v.trending?.interests ?? [])
    out.push({
      id: `trending:${t.label}`,
      label: `New fans into ${t.label.toLowerCase()}`,
      share: null,
      note: `${pct(t.newShare)} of the ${v.trending!.cohort} vs ${pct(t.earlierShare)} before`,
    });
  if (v.events.totals.uniqueAttendees >= MIN_SLICE)
    out.push({
      id: "event-goers",
      label: "Fans who show up IRL",
      share: v.fans.total ? round(v.events.totals.uniqueAttendees / v.fans.total) : null,
      note: `${v.events.totals.uniqueAttendees} attended, ${v.events.totals.bumpPhotos} bump photos, ${v.events.totals.perkUnlocks} perk unlocks` +
        (v.events.attendeeTopInterests.length ? `; mostly into ${v.events.attendeeTopInterests.map((a) => a.label.toLowerCase()).slice(0, 2).join(" and ")}` : ""),
    });
  return out;
}

export function vibesForPrompt(v: AudienceVibes): string {
  const lines = [
    `Creator: ${v.creator.name} (@${v.creator.username} on Stan)`,
    `Fans: ${v.fans.total} (${v.fans.withVibes} with synced vibes); ${v.fans.joinedLast7Days} joined in the last 7 days`,
    "",
    "Top interests (share of fans vs all Vibe-Rater users):",
    ...v.topInterests.map((t) => `- ${t.label}: ${pct(t.share)} vs ${pct(t.appWideShare)}`),
  ];
  if (v.surprisingOverlaps.length)
    lines.push("", "Surprising overlaps:", ...v.surprisingOverlaps.map((o) => `- ${o.label}: ${o.lift.toFixed(1)}x more than app-wide (${pct(o.share)} vs ${pct(o.appWideShare)})${o.alsoInto ? `, ${pct(o.alsoInto.share)} of them also into ${o.alsoInto.label}` : ""}`));
  if (v.trending?.interests.length)
    lines.push("", `Trending among ${v.trending.cohort}:`, ...v.trending.interests.map((t) => `- ${t.label}: ${pct(t.newShare)} vs ${pct(t.earlierShare)} of earlier fans`));
  const e = v.events;
  if (e.total)
    lines.push(
      "",
      `IRL events: ${e.total} so far; ${e.totals.tickets} tickets, ${e.totals.checkIns} check-ins (${e.totals.uniqueAttendees} people), ${e.totals.bumpPhotos} bump photos, ${e.totals.perkUnlocks} perk unlocks`,
      ...e.recent.slice(0, 3).map((l) => `- ${l.title} (${l.status}${l.place ? `, ${l.place}` : ""}): ${l.tickets} tickets, ${l.checkIns} check-ins, ${l.bumpPhotos} photos${l.perk ? `, perk "${l.perk}" unlocked ${l.perkUnlocks}x` : ""}`),
    );
  if (e.attendeeTopInterests.length)
    lines.push(`People who show up are into: ${e.attendeeTopInterests.map((a) => `${a.label} ${pct(a.share)}`).join(", ")}`);
  return lines.join("\n");
}

const IdeasSchema = z.object({
  ideas: z.array(
    z.object({
      format: z.enum(CONTENT_FORMATS),
      hook: z.string(),
      why: z.string(),
      slice: z.string(),
      stanTieIn: z.string(),
    }),
  ),
});

async function llmContentIdeas(v: AudienceVibes, sl: Slice[]): Promise<ContentIdea[] | null> {
  if (!llmAvailable()) return null;
  const slicesText = sl.map((s) => `- ${s.id}: ${s.label} (${s.note})`).join("\n");
  const out = await Promise.race([
    structured(
      IdeasSchema,
      "stanley_content_ideas",
      "You are a content strategist for a creator who sells on Stan (stan.store: digital products, " +
        "courses, coaching, memberships, paid events). Using ONLY the aggregate audience stats given, " +
        "write exactly 5 concrete content ideas the creator can post this week. Mix formats; at most 2 " +
        "short videos; at least one builds on their IRL events if they have any. Each idea targets " +
        "one audience slice: set slice to one of the listed slice ids exactly. hook: the actual title " +
        "or first line, under 80 characters, specific and scroll-stopping, no hashtags. why: one " +
        "sentence under 140 characters that cites a number from the stats. stanTieIn: under 90 " +
        "characters, how it drives sign-ups or sales on their Stan store. Never invent numbers, " +
        "never mention individual fans. No emoji.",
      `${vibesForPrompt(v)}\n\nAudience slices (use the id):\n${slicesText}`,
      2000,
    ),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 20_000)),
  ]);
  if (!out || out.ideas.length === 0) return null;
  const byId = new Map(sl.map((s) => [s.id, s]));
  return out.ideas.slice(0, 5).map((i) => {
    const s = byId.get(i.slice.trim()) ?? sl[0]!;
    return {
      format: i.format,
      hook: i.hook.trim().slice(0, 100),
      why: i.why.trim().slice(0, 200),
      audience: s.label,
      audienceShare: s.share,
      stanTieIn: i.stanTieIn.trim().slice(0, 120),
    };
  });
}

/** Deterministic fallback grounded in the same numbers. */
export function templateContentIdeas(v: AudienceVibes): ContentIdea[] {
  const t = v.topInterests;
  if (t.length === 0) return [];
  const short = (label: string) => label.split(/ [&,]/)[0]!;
  const lc = (label: string) => label.toLowerCase();
  const a = t[0]!, b = t[1] ?? t[0]!, c = t[2] ?? t[1] ?? t[0]!;
  const o = v.surprisingOverlaps[0];
  const tr = v.trending?.interests[0];
  const ev = v.events;
  const ideas: ContentIdea[] = [
    {
      format: "Short video (Reel/TikTok)",
      hook: `3 ${short(a.label)} picks my community can't stop talking about`,
      why: `${pct(a.share)} of your fans are into ${lc(a.label)} (${pct(a.appWideShare)} app-wide).`,
      audience: `Fans into ${lc(a.label)}`,
      audienceShare: a.share,
      stanTieIn: "End card: grab the full list free on my Stan (Vibe Pass).",
    },
    o
      ? {
          format: "Carousel post",
          hook: `Why ${short(o.label)} people secretly love ${short(o.alsoInto?.label ?? a.label)}`,
          why: `${short(o.label)} is ${o.lift.toFixed(1)}x more common in your audience than app-wide.`,
          audience: `Fans into ${lc(o.label)}`,
          audienceShare: o.share,
          stanTieIn: "Last slide teases a bundle on your Stan store.",
        }
      : {
          format: "Carousel post",
          hook: `${short(a.label)} × ${short(b.label)}: the starter pack`,
          why: `${pct(a.share)} into ${lc(a.label)} and ${pct(b.share)} into ${lc(b.label)}.`,
          audience: `Fans into ${lc(b.label)}`,
          audienceShare: b.share,
          stanTieIn: "Link the starter guide on your Stan store.",
        },
    {
      format: "Story poll",
      hook: `${short(b.label)} or ${short(c.label)}: what should my next drop be?`,
      why: `Your top two after ${lc(short(a.label))}: ${pct(b.share)} and ${pct(c.share)} of fans.`,
      audience: "All fans",
      audienceShare: 1,
      stanTieIn: "Winner becomes the next Stan product; voters get early access.",
    },
    tr
      ? {
          format: "Livestream",
          hook: `New here? Let's talk ${short(tr.label)}`,
          why: `${pct(tr.newShare)} of your ${v.trending!.cohort} are into ${lc(tr.label)} vs ${pct(tr.earlierShare)} before.`,
          audience: `New fans into ${lc(tr.label)}`,
          audienceShare: null,
          stanTieIn: "Pin your Vibe Pass link in chat to convert new viewers.",
        }
      : {
          format: "Newsletter",
          hook: `What ${v.fans.total} of you taught me about ${lc(short(a.label))}`,
          why: `Built on your audience mix: ${t.slice(0, 3).map((x) => `${pct(x.share)} ${lc(short(x.label))}`).join(", ")}.`,
          audience: "All fans",
          audienceShare: 1,
          stanTieIn: "Send it to your Stan email list with a product link.",
        },
    ev.total > 0
      ? {
          format: "IRL event",
          hook: `${short(a.label)} night, round 2: bring a friend`,
          why: `${ev.totals.uniqueAttendees} fans showed up, snapped ${plural(ev.totals.bumpPhotos, "bump photo")} and unlocked ${plural(ev.totals.perkUnlocks, "perk")}.`,
          audience: "Fans who show up IRL",
          audienceShare: v.fans.total ? round(ev.totals.uniqueAttendees / v.fans.total) : null,
          stanTieIn: "Sell tickets as a Stan event booking; photo perk = discount code.",
        }
      : {
          format: "IRL event",
          hook: `First ${short(a.label)} meetup in Toronto`,
          why: `${pct(a.share)} of your fans share ${lc(a.label)}: easy common ground IRL.`,
          audience: `Fans into ${lc(a.label)}`,
          audienceShare: a.share,
          stanTieIn: "List it as a Stan event booking.",
        },
  ];
  return ideas;
}

const IDEAS_TTL = 10 * 60_000;
const IDEAS_FALLBACK_TTL = 60_000;
const ideasCache: NonNullable<typeof g.vrStanleyIdeas> = (g.vrStanleyIdeas ??= new Map());

async function buildIdeas(creatorId: string): Promise<ContentIdeas | null> {
  const v = await audienceVibes(creatorId);
  if (!v) return null;
  const base = {
    creator: v.creator,
    generatedAt: new Date().toISOString(),
    basedOn: { fans: v.fans.total, withVibes: v.fans.withVibes, topInterests: v.topInterests.slice(0, 3).map((t) => t.label) },
  };
  if (!v.enoughData) return { ...base, ideasFrom: "template", contentIdeas: [], productIdeas: [] };
  const [content, dna] = await Promise.all([
    llmContentIdeas(v, audienceSlices(v)).catch(() => null),
    audienceDNA(creatorId).catch(() => null), // its own 10-minute cache
  ]);
  return {
    ...base,
    ideasFrom: content ? "llm" : "template",
    contentIdeas: content ?? templateContentIdeas(v),
    productIdeas: dna?.ideas ?? [],
  };
}

/** ~5 content ideas + product ideas, cached 10 minutes per creator (1 minute if the LLM failed). */
export async function contentIdeas(creatorId: string, opts: { fresh?: boolean } = {}): Promise<ContentIdeas | null> {
  const hit = ideasCache.get(creatorId);
  if (hit && !opts.fresh && Date.now() - hit.at < hit.ttl) return hit.ideas;
  const entry = { at: Date.now(), ttl: IDEAS_TTL, ideas: buildIdeas(creatorId) };
  ideasCache.set(creatorId, entry);
  try {
    const out = await entry.ideas;
    if (!out || out.ideasFrom === "template") entry.ttl = IDEAS_FALLBACK_TTL;
    return out;
  } catch (e) {
    ideasCache.delete(creatorId);
    throw e;
  }
}

// ------------------------------------------------------------------ briefing (copy-paste for Stanley)

/** A ready-to-paste briefing for Stanley (or any assistant that only takes pasted context). */
export async function stanleyBriefing(creatorId: string): Promise<string | null> {
  const [v, ideas] = await Promise.all([audienceVibes(creatorId), contentIdeas(creatorId)]);
  if (!v || !ideas) return null;
  const head =
    `Hey Stanley, here's my audience data from Vibe-Rater (my fans' interests from their Spotify/YouTube vibes, ` +
    `aggregates only, as of ${new Date(v.generatedAt).toDateString()}). Use it when I ask you for content, ` +
    `captions, product or event ideas, and cite these numbers.`;
  if (!v.enoughData)
    return `${head}\n\nI have ${v.fans.total} fans so far; not enough have synced their vibes yet for a breakdown.`;
  const ideaLines = ideas.contentIdeas.map(
    (i, n) => `${n + 1}. [${i.format}] "${i.hook}" for ${i.audience.toLowerCase()}. Why: ${i.why} Stan: ${i.stanTieIn}`,
  );
  const productLines = ideas.productIdeas.map((p) => `- ${p.name} (${p.format}, ${p.price}): ${p.why}`);
  return [
    head,
    "",
    vibesForPrompt(v),
    "",
    "Content ideas Vibe-Rater suggested (improve on these):",
    ...ideaLines,
    ...(productLines.length ? ["", "Product ideas for my Stan store:", ...productLines] : []),
    "",
    "Privacy: these are group totals only; no individual fan's data is included.",
  ].join("\n");
}
