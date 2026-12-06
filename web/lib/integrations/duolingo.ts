// Duolingo via its public profile JSON (the endpoint duolingo.com profiles load:
// /2017-06-30/users?username=). UNOFFICIAL: no API key, public profiles only, and it
// can change without notice. Treat as a bonus source, never a demo dependency.
// Signal: languages you're learning -> items ("you're both learning Korean") + a few picks.
import { HttpError } from "../http";
import { idStr, picksFromCounts, str, uniqueItems, type ExtraSourceResult } from "./types";

export const DUOLINGO_USERNAME = /^[A-Za-z0-9_.-]{1,40}$/;
const UA = "Mozilla/5.0 (compatible; VibeRater/0.1)";
const MIN_XP = 100; // skip courses someone opened once

/** Learning language -> interest slugs (on top of travel, which every course adds). */
const LANG_MAP: Record<string, string[]> = {
  ja: ["anime", "kpop-jpop"],
  ko: ["kpop-jpop"],
  es: ["latin"],
  pt: ["latin"],
  hi: ["desi"],
  ur: ["desi"],
  pa: ["desi"],
  fr: [],
  it: ["food"],
};

interface Course {
  lang: string;
  title: string;
  xp: number;
}

export function mapDuolingo(courses: Course[]): Omit<ExtraSourceResult, "placeholder"> {
  const real = courses.filter((c) => c.xp >= MIN_XP).sort((a, b) => b.xp - a.xp);
  const counts: Record<string, number> = {};
  for (const c of real) {
    counts.travel = (counts.travel ?? 0) + 1;
    for (const slug of LANG_MAP[c.lang] ?? []) counts[slug] = (counts[slug] ?? 0) + 1;
  }
  return {
    source: "duolingo",
    picks: picksFromCounts(counts),
    items: uniqueItems(real.map((c) => ({ key: `duolingo:lang:${c.lang}`, name: `Learning ${c.title}` })), 8),
  };
}

export const FIXTURE_DUOLINGO = mapDuolingo([
  { lang: "ko", title: "Korean", xp: 4200 },
  { lang: "es", title: "Spanish", xp: 1800 },
]);

export async function fetchDuolingo(username: string | undefined): Promise<ExtraSourceResult> {
  if (!username) return { ...FIXTURE_DUOLINGO, placeholder: true };
  if (!DUOLINGO_USERNAME.test(username)) throw new HttpError(400, "bad_username");

  let res: Response;
  try {
    const q = new URLSearchParams({ username });
    res = await fetch(`https://www.duolingo.com/2017-06-30/users?${q}`, {
      headers: { "user-agent": UA, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new HttpError(502, "duolingo_unreachable");
  }
  if (!res.ok) {
    console.warn(`duolingo users -> ${res.status}`); // status only
    throw new HttpError(502, "duolingo_error");
  }
  const json = (await res.json().catch(() => ({}))) as { users?: { courses?: unknown[] }[] };
  const user = json.users?.[0];
  if (!user) throw new HttpError(404, "duolingo_not_found");
  const courses: Course[] = (user.courses ?? [])
    .map((c) => {
      const x = c as { learningLanguage?: unknown; title?: unknown; xp?: unknown };
      const lang = idStr(x.learningLanguage);
      const title = str(x.title);
      return lang && title ? { lang: lang.toLowerCase(), title, xp: typeof x.xp === "number" ? x.xp : 0 } : null;
    })
    .filter((c): c is Course => c !== null);
  return { ...mapDuolingo(courses), placeholder: false };
}
