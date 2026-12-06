// The fixed Vibe Vector vocabulary. ORDER IS THE VECTOR LAYOUT: never reorder
// or remove entries once profiles exist. Append-only changes need a version bump.
export const VIBE_VERSION = 1;

export type InterestCategory = "music" | "content" | "irl";

export interface Interest {
  slug: string;
  label: string;
  category: InterestCategory;
}

const music = (slug: string, label: string): Interest => ({ slug, label, category: "music" });
const content = (slug: string, label: string): Interest => ({ slug, label, category: "content" });
const irl = (slug: string, label: string): Interest => ({ slug, label, category: "irl" });

export const INTERESTS: readonly Interest[] = [
  // 16 music
  music("hiphop", "Hip-hop & rap"),
  music("rnb-soul", "R&B & soul"),
  music("pop", "Pop"),
  music("indie-alt", "Indie & alt"),
  music("rock-metal", "Rock, punk & metal"),
  music("house-dance", "House & dance"),
  music("techno-rave", "Techno & rave"),
  music("afrobeats", "Afrobeats & amapiano"),
  music("caribbean", "Dancehall & soca"),
  music("latin", "Latin & reggaeton"),
  music("kpop-jpop", "K-pop & J-pop"),
  music("jazz-blues", "Jazz & blues"),
  music("classical-score", "Classical & film scores"),
  music("country-folk", "Country & folk"),
  music("lofi-ambient", "Lo-fi & ambient"),
  music("desi", "Desi & Bollywood"),
  // 20 content / creator
  content("tech-startups", "Tech & startups"),
  content("ai-coding", "AI & coding"),
  content("gaming", "Gaming"),
  content("streaming", "Streamers & esports"),
  content("anime", "Anime & manga"),
  content("film-tv", "Film & TV"),
  content("comedy", "Comedy & sketch"),
  content("true-crime", "True crime & mystery"),
  content("science", "Science explainers"),
  content("history", "History & docs"),
  content("finance", "Finance & investing"),
  content("fashion", "Fashion & streetwear"),
  content("beauty", "Beauty & skincare"),
  content("food", "Food & cooking"),
  content("travel", "Travel vlogs"),
  content("fitness", "Fitness & training"),
  content("basketball", "Basketball"),
  content("soccer", "Soccer"),
  content("design-art", "Design & art"),
  content("books", "Books & BookTok"),
  // 12 IRL (manual picks only)
  irl("run-club", "Run clubs"),
  irl("climbing", "Climbing"),
  irl("yoga-pilates", "Yoga & pilates"),
  irl("cycling", "Cycling"),
  irl("outdoors", "Hiking & outdoors"),
  irl("coffee", "Coffee crawls"),
  irl("nightlife", "Nightlife"),
  irl("live-music", "Live shows"),
  irl("volunteering", "Volunteering"),
  irl("photography", "Photography"),
  irl("thrifting", "Thrifting & vintage"),
  irl("board-games", "Board games & trivia"),
];

export const VIBE_DIMS = INTERESTS.length; // 48

export const INTEREST_SLUGS = INTERESTS.map((i) => i.slug);

const indexBySlug = new Map(INTERESTS.map((i, idx) => [i.slug, idx]));

export function interestIndex(slug: string): number {
  const idx = indexBySlug.get(slug);
  if (idx === undefined) throw new Error(`Unknown interest: ${slug}`);
  return idx;
}

export function isInterestSlug(slug: string): boolean {
  return indexBySlug.has(slug);
}

export function interestLabel(slug: string): string {
  return INTERESTS[interestIndex(slug)].label;
}
