// SIMULATED "other apps" for demo accounts (users.simulate_extras): believable Strava /
// Hevy / Letterboxd / Duolingo / step data next to the account's REAL sources. Shared by
// the app (sync merge) and the server (scripts/demo-me.ts, demo item names). A few items
// deliberately match the demo friend Sarah (scripts/dummy.ts).
import type { InterestPick } from "./vector";

export interface SimulatedSource {
  source: "strava" | "hevy" | "letterboxd" | "duolingo" | "steps";
  placeholder: false;
  picks: InterestPick[];
  items: { key: string; name: string }[];
}

export const SIMULATED_SOURCES: SimulatedSource[] = [
  {
    source: "strava",
    placeholder: false,
    picks: [
      { slug: "run-club", weight: 3 },
      { slug: "fitness", weight: 2 },
      { slug: "cycling", weight: 1 },
    ],
    items: [
      { key: "strava:club:sim-parkdale-roadrunners", name: "Parkdale Roadrunners" },
      { key: "strava:club:sim-toronto-run-collective", name: "Toronto Run Collective" },
    ],
  },
  {
    source: "hevy",
    placeholder: false,
    picks: [{ slug: "fitness", weight: 3 }],
    items: [{ key: "hevy:routine:push-pull-legs", name: "Push Pull Legs" }],
  },
  {
    source: "letterboxd",
    placeholder: false,
    picks: [{ slug: "film-tv", weight: 3 }],
    items: [
      { key: "film:tmdb:666277", name: "Past Lives" },
      { key: "film:tmdb:965150", name: "Aftersun" },
      { key: "film:tmdb:976893", name: "Perfect Days" },
      { key: "film:tmdb:693134", name: "Dune: Part Two" },
    ],
  },
  {
    source: "duolingo",
    placeholder: false,
    picks: [
      { slug: "travel", weight: 2 },
      { slug: "latin", weight: 1 },
    ],
    items: [{ key: "duolingo:lang:es", name: "Spanish" }],
  },
  {
    source: "steps",
    placeholder: false,
    picks: [{ slug: "outdoors", weight: 1 }],
    items: [{ key: "steps:tier:10k", name: "10k steps a day" }],
  },
];

export const SIMULATED_ITEMS: { key: string; name: string }[] = SIMULATED_SOURCES.flatMap((s) => s.items);
