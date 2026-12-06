// Audience DNA: what a creator's fans are into, and what to launch next on Stan.
// PRIVACY: everything here is an aggregate computed in SQL. No individual fan's tags,
// vibe or identity ever leave the database, and audiences under MIN_AUDIENCE aren't shown.
import { z } from "zod";
import { INTERESTS, interestLabel, isInterestSlug, VIBE_DIMS } from "@viberater/shared";
import { sql } from "@/lib/db";
import { llmAvailable, structured } from "@/lib/llm";

export const MIN_AUDIENCE = 3;

export interface InterestShare {
  slug: string;
  label: string;
  fans: number; // fans with this as a strong interest
  share: number; // fans / tagged fans, 0..1
  baseShare: number; // same share across the whole user base, 0..1
  avgVibe: number; // mean vibe weight on this dimension across fans
}

export interface Overlap extends InterestShare {
  lift: number; // share / baseShare
  pairedWith: { label: string; share: number } | null; // of these fans, the share also into a top interest
}

export interface ProductIdea {
  name: string;
  format: string;
  price: string;
  why: string;
}

export interface AudienceDNA {
  creatorId: string;
  creatorName: string;
  fans: number;
  taggedFans: number;
  baseUsers: number;
  avgVibe: number[];
  top: InterestShare[];
  overlaps: Overlap[];
  ideas: ProductIdea[];
  ideasFrom: "llm" | "template";
}

type Stats = Omit<AudienceDNA, "ideas" | "ideasFrom">;
export type AudienceStats = Stats;

const fansCte = (creatorId: string) => sql`
  select u.id, u.tags, u.vibe from fans_of(${creatorId}) ff join users u on u.id = ff.id where u.id <> ${creatorId}`;

/** Uncached SQL aggregates (no LLM). Used by Audience DNA and the Stanley integration (lib/stanley.ts). */
export async function audienceStats(creatorId: string): Promise<Stats | null> {
  const [creator] = await sql<{ name: string }[]>`select name from users where id = ${creatorId}`;
  if (!creator) return null;

  const [summary] = await sql<{ fans: number; tagged: number; avg: string | null; base: number }[]>`
    with f as (${fansCte(creatorId)})
    select (select count(*)::int from f) as fans,
           (select count(*)::int from f where cardinality(tags) > 0) as tagged,
           (select avg(vibe)::text from f where vibe is not null) as avg,
           (select count(*)::int from users where cardinality(tags) > 0 and not is_creator) as base`;

  const fanTags = await sql<{ t: string; n: number }[]>`
    with f as (${fansCte(creatorId)})
    select t, count(*)::int as n from f, unnest(f.tags) t group by t`;
  const baseTags = await sql<{ t: string; n: number }[]>`
    select t, count(*)::int as n from users u, unnest(u.tags) t where not u.is_creator group by t`;
  const pairs = await sql<{ a: string; b: string; n: number }[]>`
    with f as (${fansCte(creatorId)})
    select a, b, count(*)::int as n from f, unnest(f.tags) a, unnest(f.tags) b where a <> b group by a, b`;

  const avgVibe: number[] = summary.avg ? (JSON.parse(summary.avg) as number[]) : new Array(VIBE_DIMS).fill(0);
  const tagged = Math.max(1, summary.tagged);
  const base = Math.max(1, summary.base);
  const baseBySlug = new Map(baseTags.map((r) => [r.t, r.n]));

  const shares: InterestShare[] = fanTags
    .filter((r) => isInterestSlug(r.t))
    .map((r) => {
      const idx = INTERESTS.findIndex((i) => i.slug === r.t);
      return {
        slug: r.t,
        label: interestLabel(r.t),
        fans: r.n,
        share: r.n / tagged,
        baseShare: (baseBySlug.get(r.t) ?? r.n) / base,
        avgVibe: avgVibe[idx] ?? 0,
      };
    })
    .sort((a, b) => b.share - a.share || b.avgVibe - a.avgVibe);

  const top = shares.slice(0, 8);
  const obvious = new Set(top.slice(0, 3).map((s) => s.slug));
  const minFans = Math.max(2, Math.ceil(tagged * 0.15));
  // Smoothed lift so a single fan doesn't produce a 5x headline.
  const lift = (s: InterestShare) => (s.fans + 0.5) / (tagged + 1) / Math.max(0.01, s.baseShare);
  const overlaps: Overlap[] = shares
    .filter((s) => !obvious.has(s.slug) && s.fans >= minFans)
    .map((s) => ({ ...s, lift: lift(s) }))
    .filter((s) => s.lift >= 1.1)
    .sort((a, b) => b.lift - a.lift)
    .slice(0, 3)
    .map((s) => {
      // Of the fans into this interest, which top-3 interest do they most share?
      const best = pairs
        .filter((p) => p.a === s.slug && obvious.has(p.b))
        .sort((x, y) => y.n - x.n)[0];
      return { ...s, pairedWith: best ? { label: interestLabel(best.b), share: best.n / s.fans } : null };
    });

  return {
    creatorId,
    creatorName: creator.name,
    fans: summary.fans,
    taggedFans: summary.tagged,
    baseUsers: summary.base,
    avgVibe,
    top,
    overlaps,
  };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

// ------------------------------------------------------------------ product ideas

const IdeasSchema = z.object({
  ideas: z.array(
    z.object({
      name: z.string(),
      format: z.string(),
      price: z.string(),
      why: z.string(),
    }),
  ),
});

function statsForPrompt(s: Stats): string {
  const top = s.top.map((t) => `- ${t.label}: ${pct(t.share)} of fans (vs ${pct(t.baseShare)} of all users)`).join("\n");
  const over = s.overlaps
    .map((o) =>
      `- ${o.label}: ${pct(o.share)} of fans vs ${pct(o.baseShare)} of all users (${o.lift.toFixed(1)}x)` +
      (o.pairedWith ? `; ${pct(o.pairedWith.share)} of them are also into ${o.pairedWith.label}` : ""),
    )
    .join("\n");
  return `Creator: ${s.creatorName}\nFans: ${s.fans}\n\nTop interests:\n${top}\n\nOver-represented vs the whole app:\n${over || "(none)"}`;
}

async function llmIdeas(s: Stats): Promise<ProductIdea[] | null> {
  if (!llmAvailable()) return null;
  const out = await Promise.race([
    structured(
      IdeasSchema,
      "stan_product_ideas",
      "You advise a creator on what to sell next on Stan (stan.store), a link-in-bio store for " +
        "digital products, courses, 1:1 coaching calls, memberships and paid event bookings. " +
        "Given aggregate stats about their fans, suggest exactly 3 concrete products. Favour combos " +
        "that bundle a top interest with a surprising over-represented one, and at least one IRL " +
        "event in Toronto. name: under 50 characters, specific and catchy. format: one of Digital " +
        "product, Course, Coaching, Membership, Event. price: like \"$15\" or \"$9/mo\", realistic for " +
        "fans. why: one sentence under 120 characters that cites a number from the stats. No emoji.",
      statsForPrompt(s),
      1500,
    ),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 15_000)),
  ]);
  if (!out || out.ideas.length === 0) return null;
  return out.ideas.slice(0, 3).map((i) => ({
    name: i.name.trim().slice(0, 70),
    format: i.format.trim().slice(0, 30),
    price: i.price.trim().slice(0, 12),
    why: i.why.trim().slice(0, 180),
  }));
}

/** Deterministic fallback, still grounded in the numbers. */
export function templateIdeas(s: Stats): ProductIdea[] {
  const cat = (slug: string) => INTERESTS.find((i) => i.slug === slug)?.category;
  const pool = [...s.top, ...s.overlaps];
  const irl = pool.find((t) => cat(t.slug) === "irl") ?? s.top[0];
  const content = pool.find((t) => cat(t.slug) === "content" && t.slug !== irl?.slug) ?? s.top[1] ?? s.top[0];
  const music = pool.find((t) => cat(t.slug) === "music") ?? s.top[2] ?? s.top[0];
  const twist = s.overlaps[0] ?? s.top[1] ?? s.top[0];
  if (!irl || !content || !music || !twist) return [];
  const short = (t: InterestShare) => t.label.split(/ [&,]/)[0];
  return [
    {
      name: `${short(irl)} meetup + ${short(music)} playlist`,
      format: "Event",
      price: "$15",
      why: `${pct(irl.share)} of your fans are into ${irl.label.toLowerCase()} and ${pct(music.share)} into ${music.label.toLowerCase()}.`,
    },
    {
      name: `The ${short(content)} starter guide`,
      format: "Digital product",
      price: "$12",
      why: `${pct(content.share)} of your fans follow ${content.label.toLowerCase()} (${pct(content.baseShare)} app-wide).`,
    },
    {
      name: `${short(twist)} × ${short(s.top[0]!)} crew`,
      format: "Membership",
      price: "$8/mo",
      why: s.overlaps[0]
        ? `${short(s.overlaps[0])} is ${s.overlaps[0].lift.toFixed(1)}x more common in your audience than app-wide.`
        : `${pct(twist.share)} of your fans share ${twist.label.toLowerCase()}.`,
    },
  ];
}

// ------------------------------------------------------------------ cache

const TTL_MS = 10 * 60_000;
const FALLBACK_TTL_MS = 60_000; // retry the LLM sooner if it failed
const g = globalThis as unknown as { vrAudience?: Map<string, { at: number; ttl: number; dna: Promise<AudienceDNA | null> }> };
const cache = (g.vrAudience ??= new Map());

async function build(creatorId: string): Promise<AudienceDNA | null> {
  const stats = await audienceStats(creatorId);
  if (!stats) return null;
  if (stats.fans < MIN_AUDIENCE || stats.top.length === 0) return { ...stats, top: [], overlaps: [], ideas: [], ideasFrom: "template" };
  let ideas: ProductIdea[] | null = null;
  try {
    ideas = await llmIdeas(stats);
  } catch {
    ideas = null; // fall through to the template
  }
  return ideas ? { ...stats, ideas, ideasFrom: "llm" } : { ...stats, ideas: templateIdeas(stats), ideasFrom: "template" };
}

/** Cached ~10 minutes per creator (in-flight calls are shared) so refreshes don't re-bill the LLM. */
export async function audienceDNA(creatorId: string): Promise<AudienceDNA | null> {
  const hit = cache.get(creatorId);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.dna;
  const entry = { at: Date.now(), ttl: TTL_MS, dna: build(creatorId) };
  cache.set(creatorId, entry);
  try {
    const dna = await entry.dna;
    if (!dna || dna.ideasFrom === "template") entry.ttl = FALLBACK_TTL_MS;
    return dna;
  } catch (e) {
    cache.delete(creatorId);
    throw e;
  }
}
