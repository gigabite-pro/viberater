// Hevy (gym tracker) via its official public API. Needs Hevy Pro: the user copies their
// API key from hevy.com/settings?developer and pastes it once. The key is sent per
// request, used for one fetch, and never stored or logged on the server.
// Signal: lifting = fitness, plus cardio/yoga/climbing exercises; favorite exercises as items
// (built-in exercise template ids are shared across Hevy users, so they can match).
import { HttpError } from "../http";
import { picksFromCounts, str, uniqueItems, type ExtraSourceResult } from "./types";

const BASE = "https://api.hevyapp.com/v1";
const PAGES = 3; // pageSize max is 10 -> the last 30 workouts

/** Exercise-title keyword -> interest slug. Anything unmatched counts as lifting (fitness). */
const KEYWORDS: [RegExp, string][] = [
  [/\b(running|treadmill|sprint)/i, "run-club"],
  [/\b(cycling|bike|spin)/i, "cycling"],
  [/\b(yoga|pilates)/i, "yoga-pilates"],
  [/\b(climb|boulder)/i, "climbing"],
  [/\b(hik|walking|ruck)/i, "outdoors"],
];

interface Exercise {
  title: string;
  templateId?: string;
  sets: number;
}

export function mapHevy(workouts: Exercise[][]): Omit<ExtraSourceResult, "placeholder"> {
  const counts: Record<string, number> = {};
  const freq = new Map<string, { name: string; sets: number }>();
  for (const w of workouts) {
    counts.fitness = (counts.fitness ?? 0) + 1;
    for (const e of w) {
      const hit = KEYWORDS.find(([re]) => re.test(e.title));
      if (hit) counts[hit[1]] = (counts[hit[1]] ?? 0) + 1;
      const key = e.templateId ?? e.title.toLowerCase();
      const prev = freq.get(key);
      freq.set(key, { name: e.title, sets: (prev?.sets ?? 0) + e.sets });
    }
  }
  const top = [...freq.entries()].sort((a, b) => b[1].sets - a[1].sets).slice(0, 5);
  return {
    source: "hevy",
    picks: picksFromCounts(counts),
    items: uniqueItems(top.map(([key, v]) => ({ key: `hevy:exercise:${key}`, name: v.name }))),
  };
}

export const FIXTURE_HEVY = mapHevy([
  [
    { title: "Bench Press (Barbell)", sets: 4 },
    { title: "Bulgarian Split Squat", sets: 3 },
  ],
  [
    { title: "Deadlift (Barbell)", sets: 4 },
    { title: "Treadmill", sets: 1 },
  ],
  [
    { title: "Bench Press (Barbell)", sets: 5 },
    { title: "Pull Up", sets: 4 },
  ],
]);

export async function fetchHevy(apiKey: string | undefined): Promise<ExtraSourceResult> {
  if (!apiKey) return { ...FIXTURE_HEVY, placeholder: true };

  const workouts: Exercise[][] = [];
  for (let page = 1; page <= PAGES; page++) {
    let res: Response;
    try {
      res = await fetch(`${BASE}/workouts?page=${page}&pageSize=10`, {
        headers: { "api-key": apiKey, accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new HttpError(502, "hevy_unreachable");
    }
    if (res.status === 401 || res.status === 403) throw new HttpError(400, "hevy_bad_key");
    if (res.status === 404 && page > 1) break; // past the last page
    if (!res.ok) {
      console.warn(`hevy workouts -> ${res.status}`); // status only
      throw new HttpError(502, "hevy_error");
    }
    const json = (await res.json()) as { page_count?: number; workouts?: unknown[] };
    for (const w of json.workouts ?? []) {
      const exercises = (w as { exercises?: unknown[] }).exercises ?? [];
      workouts.push(
        exercises
          .map((e): Exercise | null => {
            const x = e as { title?: unknown; exercise_template_id?: unknown; sets?: unknown[] };
            const title = str(x.title);
            return title ? { title, templateId: str(x.exercise_template_id), sets: Array.isArray(x.sets) ? x.sets.length : 1 } : null;
          })
          .filter((x): x is Exercise => x !== null),
      );
    }
    if (!json.page_count || page >= json.page_count) break;
  }
  return { ...mapHevy(workouts), placeholder: false };
}

const HEVY_USERNAME = /^[A-Za-z0-9_.-]{2,40}$/;

/**
 * Logged-out Hevy profile: the only workout data Hevy shows publicly is the total count
 * (hevy.com/user/<u>, in the page's __NEXT_DATA__ metadata). Bucketed so similar lifters match.
 */
export async function fetchHevyPublic(username: string): Promise<{ count: number; item: { key: string; name: string } } | null> {
  if (!HEVY_USERNAME.test(username)) return null;
  try {
    const res = await fetch(`https://hevy.com/user/${encodeURIComponent(username)}`, {
      headers: { "user-agent": "Mozilla/5.0 (Vibe-Rater)", accept: "text/html" },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    const count = Number(m ? JSON.parse(m[1])?.props?.pageProps?.metadata?.workout_count : NaN);
    if (!Number.isFinite(count) || count <= 0) return null;
    const bucket = count >= 250 ? "250+" : count >= 100 ? "100+" : count >= 50 ? "50+" : count >= 10 ? "10+" : null;
    if (!bucket) return null;
    return { count, item: { key: `hevy:workouts:${bucket}`, name: `${bucket} workouts on Hevy` } };
  } catch {
    return null;
  }
}
