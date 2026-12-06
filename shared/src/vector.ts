import { INTERESTS, VIBE_DIMS, interestIndex, isInterestSlug } from "./interests";

export interface InterestPick {
  slug: string;
  /** 1 = mild, 2 = solid, 3 = core identity */
  weight: 1 | 2 | 3;
}

/** Merge pick lists (genre lookup, model, manual), keeping the max weight per slug. */
export function mergePicks(...lists: InterestPick[][]): InterestPick[] {
  const best = new Map<string, InterestPick["weight"]>();
  for (const list of lists) {
    for (const p of list) {
      if (!isInterestSlug(p.slug)) continue;
      best.set(p.slug, Math.max(best.get(p.slug) ?? 0, p.weight) as InterestPick["weight"]);
    }
  }
  return [...best].map(([slug, weight]) => ({ slug, weight }));
}

/** Genre hit counts -> weighted picks. Top genre buckets get weight 3. */
export function countsToPicks(counts: Record<string, number>): InterestPick[] {
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const max = entries[0]?.[1] ?? 0;
  return entries.map(([slug, n]) => ({
    slug,
    weight: (n >= max * 0.6 ? 3 : n >= max * 0.3 ? 2 : 1) as InterestPick["weight"],
  }));
}

/** Deterministic picks -> unit-length 48-dim vector. */
export function picksToVector(picks: InterestPick[]): number[] {
  const v = new Array<number>(VIBE_DIMS).fill(0);
  for (const p of picks) v[interestIndex(p.slug)] = p.weight;
  const norm = Math.hypot(...v);
  return norm === 0 ? v : v.map((x) => round4(x / norm));
}

export function vectorToPicks(v: number[], min = 0.05): { slug: string; value: number }[] {
  return v
    .map((value, i) => ({ slug: INTERESTS[i].slug, value }))
    .filter((p) => p.value > min)
    .sort((a, b) => b.value - a.value);
}

/** pgvector text format: "[0.1,0.2,...]" */
export function toPgVector(v: number[]): string {
  return `[${v.join(",")}]`;
}

function round4(x: number): number {
  return Math.round(x * 1e4) / 1e4;
}
