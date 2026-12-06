// Client for the extra vibe sources (/api/integrations/*) plus the on-device step counter.
// Every source resolves to the same ExtraSourceResult: picks to merge, items to hash HERE.
import { Pedometer } from "expo-sensors";
import type { InterestPick } from "@viberater/shared";
import { apiFetch, ApiError } from "./api";
import { getSession } from "./session";

export type ExtraSource = "strava" | "hevy" | "letterboxd" | "duolingo" | "steps" | "field";

export interface ExtraItem {
  /** Stable entity id, hashed on the phone with clientHash(). e.g. strava:club:123, film:tmdb:550 */
  key: string;
  /** Display name, never uploaded. */
  name: string;
}

export interface ExtraSourceResult {
  source: ExtraSource;
  /** True = sample data (no keys/username): fine for demos, maybe skip for real profiles. */
  placeholder: boolean;
  picks: InterestPick[];
  items: ExtraItem[];
}

export interface ConnectResponse {
  source: "strava";
  placeholder: boolean;
  redirectUrl: string | null;
  alreadyConnected: boolean;
}

export interface StatusResponse {
  sources: { strava: { placeholder: boolean; connected: boolean } };
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const session = getSession();
  const res = await apiFetch(
    path,
    {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", ...(session ? { "x-vr-secret": session.secret } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    },
    25_000,
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (json as { error?: string }).error ?? "error");
  return json as T;
}

export const integrations = {
  status: () => call<StatusResponse>("/api/integrations/status"),
  connect: (source: "strava", callbackUrl?: string) => call<ConnectResponse>("/api/integrations/connect", { source, callbackUrl }),
  /** username for Letterboxd/Duolingo, apiKey for Hevy. Omit both -> sample data (placeholder). */
  fetch: (
    source: Exclude<ExtraSource, "steps" | "field">,
    opts: { username?: string; apiKey?: string } = {},
  ) => call<ExtraSourceResult>("/api/integrations/fetch", { source, ...opts }),
};

// ---------------------------------------------------------------- "your field" (LinkedIn stand-in)

/**
 * LinkedIn's self-serve API only returns name/photo/email/locale, so work context is a
 * tap instead. Picks + a `field:<id>` item ("you both work in design").
 */
export const FIELDS: { id: string; label: string; picks: InterestPick[] }[] = [
  { id: "software", label: "Software & AI", picks: [{ slug: "ai-coding", weight: 3 }, { slug: "tech-startups", weight: 2 }] },
  { id: "startups", label: "Startups & founders", picks: [{ slug: "tech-startups", weight: 3 }] },
  { id: "design", label: "Design & product", picks: [{ slug: "design-art", weight: 3 }, { slug: "tech-startups", weight: 1 }] },
  { id: "finance", label: "Finance & consulting", picks: [{ slug: "finance", weight: 3 }] },
  { id: "creator", label: "Creators & media", picks: [{ slug: "film-tv", weight: 2 }, { slug: "photography", weight: 1 }] },
  { id: "science", label: "Research & science", picks: [{ slug: "science", weight: 3 }] },
  { id: "health", label: "Health & fitness", picks: [{ slug: "fitness", weight: 3 }] },
  { id: "food", label: "Food & hospitality", picks: [{ slug: "food", weight: 3 }] },
  { id: "fashion", label: "Fashion & beauty", picks: [{ slug: "fashion", weight: 3 }, { slug: "beauty", weight: 2 }] },
  { id: "music", label: "Music & events", picks: [{ slug: "live-music", weight: 3 }, { slug: "nightlife", weight: 1 }] },
  { id: "student", label: "Still a student", picks: [] },
];

export function mapFields(ids: string[]): ExtraSourceResult {
  const chosen = FIELDS.filter((f) => ids.includes(f.id));
  const best = new Map<string, InterestPick["weight"]>();
  for (const f of chosen) for (const p of f.picks) best.set(p.slug, Math.max(best.get(p.slug) ?? 0, p.weight) as InterestPick["weight"]);
  return {
    source: "field",
    placeholder: false,
    picks: [...best].map(([slug, weight]) => ({ slug, weight })),
    items: chosen.map((f) => ({ key: `field:${f.id}`, name: f.id === "student" ? "Still a student" : `Works in ${f.label}` })),
  };
}

// ---------------------------------------------------------------- steps (on device)

/**
 * "Stompers-style" step signal, read on this phone from Core Motion (last 7 days, the
 * most iOS keeps for the pedometer). Nothing leaves the phone except a coarse tier hash.
 */
export async function readSteps(): Promise<ExtraSourceResult & { avgSteps: number }> {
  if (!(await Pedometer.isAvailableAsync())) throw new ApiError(0, "steps_unavailable");
  const perm = await Pedometer.requestPermissionsAsync();
  if (!perm.granted) throw new ApiError(0, "steps_denied");
  const end = new Date();
  const start = new Date(end.getTime() - 7 * 86_400_000);
  const { steps } = await Pedometer.getStepCountAsync(start, end);
  return { ...mapSteps(steps / 7), avgSteps: Math.round(steps / 7) };
}

export function mapSteps(avg: number): ExtraSourceResult {
  const tier = avg >= 15_000 ? 15 : avg >= 10_000 ? 10 : avg >= 7_000 ? 7 : 0;
  const picks: InterestPick[] =
    tier >= 15 ? [{ slug: "outdoors", weight: 3 }, { slug: "fitness", weight: 1 }]
    : tier >= 10 ? [{ slug: "outdoors", weight: 2 }]
    : tier >= 7 ? [{ slug: "outdoors", weight: 1 }]
    : [];
  return {
    source: "steps",
    placeholder: false,
    picks,
    items: tier ? [{ key: `steps:tier:${tier}k`, name: `${tier}k+ steps a day` }] : [],
  };
}
