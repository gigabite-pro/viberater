// Letterboxd via the public per-user RSS feed (letterboxd.com/<username>/rss/): the
// last ~50 diary entries with rating, like and TMDB id. No auth, public data only.
// Signal: Film & TV (weighted by how much they log) + loved films as items, keyed by
// TMDB id so the same film can match from any future source (Trakt, etc.).
import { HttpError } from "../http";
import { uniqueItems, type ExtraItem, type ExtraSourceResult } from "./types";

export const LETTERBOXD_USERNAME = /^[A-Za-z0-9_]{1,40}$/;
const UA = "Mozilla/5.0 (compatible; VibeRater/0.1)";

interface Entry {
  title: string;
  year?: string;
  rating?: number;
  liked: boolean;
  tmdbId?: string;
  slug?: string;
}

const tag = (xml: string, name: string): string | undefined => {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m?.[1]?.replace(/^<!\[CDATA\[|\]\]>$/g, "").trim() || undefined;
};

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'");

export function parseLetterboxdRss(xml: string): Entry[] {
  const out: Entry[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const item = m[1];
    const title = tag(item, "letterboxd:filmTitle");
    if (!title) continue; // lists and other non-diary items
    const rating = Number(tag(item, "letterboxd:memberRating"));
    out.push({
      title: decode(title),
      year: tag(item, "letterboxd:filmYear"),
      rating: Number.isFinite(rating) && rating > 0 ? rating : undefined,
      liked: tag(item, "letterboxd:memberLike") === "Yes",
      tmdbId: tag(item, "tmdb:movieId"),
      slug: tag(item, "link")?.match(/\/film\/([^/]+)\//)?.[1],
    });
  }
  return out;
}

export function mapLetterboxd(entries: Entry[]): Omit<ExtraSourceResult, "placeholder"> {
  const n = entries.length;
  const weight = n >= 15 ? 3 : n >= 5 ? 2 : 1;
  // Loved first (liked or 4+ stars), then best-rated.
  const loved = entries
    .filter((e) => e.liked || (e.rating ?? 0) >= 4)
    .sort((a, b) => Number(b.liked) - Number(a.liked) || (b.rating ?? 0) - (a.rating ?? 0));
  const items: ExtraItem[] = loved
    .map((e) => {
      const key = e.tmdbId ? `film:tmdb:${e.tmdbId}` : e.slug ? `letterboxd:film:${e.slug}` : "";
      return { key, name: e.year ? `${e.title} (${e.year})` : e.title };
    })
    .filter((i) => i.key);
  return { source: "letterboxd", picks: n ? [{ slug: "film-tv", weight }] : [], items: uniqueItems(items, 15) };
}

export const FIXTURE_LETTERBOXD = mapLetterboxd([
  { title: "Past Lives", year: "2023", rating: 5, liked: true, tmdbId: "666277" },
  { title: "Aftersun", year: "2022", rating: 4.5, liked: true, tmdbId: "965150" },
  { title: "Perfect Days", year: "2023", rating: 4, liked: false, tmdbId: "976893" },
  { title: "Spider-Man: Across the Spider-Verse", year: "2023", rating: 4.5, liked: true, tmdbId: "569094" },
  { title: "The Holdovers", year: "2023", rating: 3.5, liked: false, tmdbId: "840430" },
  { title: "Dune: Part Two", year: "2024", rating: 4, liked: false, tmdbId: "693134" },
]);

export async function fetchLetterboxd(username: string | undefined): Promise<ExtraSourceResult> {
  if (!username) return { ...FIXTURE_LETTERBOXD, placeholder: true };
  if (!LETTERBOXD_USERNAME.test(username)) throw new HttpError(400, "bad_username");

  let res: Response;
  try {
    res = await fetch(`https://letterboxd.com/${username.toLowerCase()}/rss/`, {
      headers: { "user-agent": UA, accept: "application/rss+xml, application/xml" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new HttpError(502, "letterboxd_unreachable");
  }
  if (res.status === 404) throw new HttpError(404, "letterboxd_not_found");
  if (!res.ok) {
    console.warn(`letterboxd rss -> ${res.status}`); // status only
    throw new HttpError(502, "letterboxd_error");
  }
  return { ...mapLetterboxd(parseLetterboxdRss(await res.text())), placeholder: false };
}
