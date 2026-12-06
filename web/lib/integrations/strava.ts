// Strava via Composio managed OAuth (scopes: read, activity:read, profile:read_all).
// Signal: what you actually do (sport types over the last 90 days) + which clubs you're in.
// Clubs are the rare items: "someone here is also in Parkdale Run Club".
// Only sport types and club id/name are read; routes, maps, times and locations are dropped.
import { extraConfigured, extraExecute, findArray } from "./composio-extra";
import { idStr, picksFromCounts, str, uniqueItems, type ExtraItem, type ExtraSourceResult } from "./types";

/** Strava sport_type (or legacy `type`) -> interest slugs. */
const SPORT_MAP: Record<string, string[]> = {
  Run: ["run-club"],
  TrailRun: ["run-club", "outdoors"],
  VirtualRun: ["run-club"],
  Ride: ["cycling"],
  GravelRide: ["cycling", "outdoors"],
  MountainBikeRide: ["cycling", "outdoors"],
  EMountainBikeRide: ["cycling", "outdoors"],
  EBikeRide: ["cycling"],
  VirtualRide: ["cycling"],
  Velomobile: ["cycling"],
  Handcycle: ["cycling"],
  Hike: ["outdoors"],
  Walk: ["outdoors"],
  Snowshoe: ["outdoors"],
  BackcountrySki: ["outdoors"],
  NordicSki: ["outdoors"],
  AlpineSki: ["outdoors"],
  Snowboard: ["outdoors"],
  IceSkate: ["outdoors"],
  Kayaking: ["outdoors"],
  Canoeing: ["outdoors"],
  StandUpPaddling: ["outdoors"],
  Surfing: ["outdoors"],
  Kitesurf: ["outdoors"],
  Windsurf: ["outdoors"],
  Sail: ["outdoors"],
  Golf: ["outdoors"],
  RockClimbing: ["climbing"],
  Yoga: ["yoga-pilates"],
  Pilates: ["yoga-pilates"],
  WeightTraining: ["fitness"],
  Crossfit: ["fitness"],
  HighIntensityIntervalTraining: ["fitness"],
  Workout: ["fitness"],
  Elliptical: ["fitness"],
  StairStepper: ["fitness"],
  Rowing: ["fitness"],
  VirtualRow: ["fitness"],
  Swim: ["fitness"],
  Tennis: ["fitness"],
  Pickleball: ["fitness"],
  Badminton: ["fitness"],
  Squash: ["fitness"],
  TableTennis: ["fitness"],
  Racquetball: ["fitness"],
  Soccer: ["soccer"],
  Basketball: ["basketball"],
  Skateboard: ["outdoors"],
};

/** Club sport_type -> slug. A club membership is a strong, deliberate signal. */
const CLUB_MAP: Record<string, string> = { running: "run-club", cycling: "cycling", triathlon: "run-club" };
const CLUB_BOOST = 6;
const DAYS = 90;

export function mapStrava(sports: string[], clubs: { id: string; name: string; sport?: string }[]): Omit<ExtraSourceResult, "placeholder"> {
  const counts: Record<string, number> = {};
  for (const s of sports) for (const slug of SPORT_MAP[s] ?? []) counts[slug] = (counts[slug] ?? 0) + 1;
  for (const c of clubs) {
    const slug = c.sport ? CLUB_MAP[c.sport] : undefined;
    if (slug) counts[slug] = (counts[slug] ?? 0) + CLUB_BOOST;
  }
  const items: ExtraItem[] = clubs.map((c) => ({ key: `strava:club:${c.id}`, name: c.name }));
  return { source: "strava", picks: picksFromCounts(counts), items: uniqueItems(items) };
}

export const FIXTURE_STRAVA = mapStrava(
  ["Run", "Run", "Run", "Run", "Run", "Run", "TrailRun", "Ride", "Ride", "Hike", "WeightTraining", "Yoga"],
  [
    { id: "fixture-parkdale-run-club", name: "Parkdale Run Club", sport: "running" },
    { id: "fixture-midnight-runners-to", name: "Midnight Runners Toronto", sport: "running" },
    { id: "fixture-velo-toronto", name: "Velo Toronto Sunday Spin", sport: "cycling" },
  ],
);

export async function fetchStrava(userId: string): Promise<ExtraSourceResult> {
  if (!extraConfigured("strava")) return { ...FIXTURE_STRAVA, placeholder: true };

  const after = Math.floor(Date.now() / 1000) - DAYS * 86_400;
  const [activitiesRaw, clubsRaw] = await Promise.all([
    extraExecute("strava", "STRAVA_LIST_ATHLETE_ACTIVITIES", userId, { after, per_page: 100, page: 1 }),
    extraExecute("strava", "STRAVA_LIST_ATHLETE_CLUBS", userId, { per_page: 50, page: 1 }),
  ]);

  // Keep ONLY the sport type of each activity; everything else is dropped right here.
  const sports = findArray(activitiesRaw, (o) => "sport_type" in o || ("type" in o && "distance" in o))
    .map((a) => str(a.sport_type) ?? str(a.type))
    .filter((s): s is string => Boolean(s));

  const clubs = findArray(clubsRaw, (o) => "name" in o && "id" in o && ("sport_type" in o || "member_count" in o))
    .map((c) => ({ id: idStr(c.id), name: str(c.name), sport: str(c.sport_type) }))
    .filter((c): c is { id: string; name: string; sport: string | undefined } => Boolean(c.id && c.name));

  return { ...mapStrava(sports, clubs), placeholder: false };
}
