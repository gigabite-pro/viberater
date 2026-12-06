// Extra vibe sources beyond Spotify/YouTube/Google ("connect more").
// Every source returns the same contract so the app can merge it into "Sync my vibe":
//   picks -> merged with mergePicks()
//   items -> hashed ON THE PHONE with clientHash(key), names kept on the phone for decoding.
// PRIVACY: everything in this folder is pass-through. Raw third-party data is read,
// mapped to picks/items in memory and dropped. Nothing is stored or logged.
import { countsToPicks, isInterestSlug, type InterestPick } from "@viberater/shared";

export const EXTRA_SOURCES = ["strava", "hevy", "letterboxd", "duolingo"] as const;
export type ExtraSource = (typeof EXTRA_SOURCES)[number];

/** Sources that connect through Composio OAuth (connect/status routes). */
export const OAUTH_SOURCES = ["strava"] as const;
export type OAuthSource = (typeof OAUTH_SOURCES)[number];

export interface ExtraItem {
  /** Stable entity id; the phone hashes it with clientHash(). e.g. strava:club:123, film:tmdb:550 */
  key: string;
  /** Display name, kept on the phone only (decodes "you both love X"). */
  name: string;
}

export interface ExtraSourceResult {
  source: ExtraSource;
  placeholder: boolean;
  picks: InterestPick[];
  items: ExtraItem[];
}

export const ITEM_CAP = 20;

/** Slug hit counts -> picks, ignoring unknown slugs (the mapping tables are hand-written). */
export function picksFromCounts(counts: Record<string, number>): InterestPick[] {
  const clean = Object.fromEntries(Object.entries(counts).filter(([slug, n]) => n > 0 && isInterestSlug(slug)));
  return countsToPicks(clean);
}

/** Dedupe by key, cap. */
export function uniqueItems(items: ExtraItem[], cap = ITEM_CAP): ExtraItem[] {
  const seen = new Set<string>();
  const out: ExtraItem[] = [];
  for (const it of items) {
    if (!it.key || !it.name || seen.has(it.key)) continue;
    seen.add(it.key);
    out.push(it);
    if (out.length >= cap) break;
  }
  return out;
}

export const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);
export const idStr = (v: unknown): string | undefined =>
  typeof v === "number" && Number.isFinite(v) ? String(v) : str(v);
