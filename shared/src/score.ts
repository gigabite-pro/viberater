// Vibe Score. Calibrated (Sat Dec 5) on the Supabase data: 40 seed profiles plus real
// synced users, 903 pairs. Centered cosine there has median -0.10, p90 0.25, and a
// per-user best of ~0.77 for seed users but ~0.35 for broad real profiles.
//
//   t      = clamp((S - simLow) / (simHigh - simLow), 0, 1) ^ curve   (curve < 1 lifts the middle)
//   Base   = t * baseMax * K,  K = 1 - confidencePenalty * (1 - confidence)
//   Rarity = min(rarityMax, sum_i  item_i * rarityDecay^i)  over shared items, rarest first,
//            item = min(rarityPerItemMax, rarityPerHit * log2(totalUsers / usersWithIt))
//   Score  = min(99, round(Base + Rarity + 3 if same venue))
//
// Result on that data: median pair ~35, typical best match ~89 (p90 97, no pile-up at 99),
// a broad real profile's best match ~78. One rare shared artist ~9 pts, four ~18.
export const SCORE = {
  simLow: -0.45,
  simHigh: 1,
  curve: 0.65,
  baseMax: 88,
  /** Low-data users lose at most this share of the base score. */
  confidencePenalty: 0.25,
  rarityPerHit: 2.5,
  rarityPerItemMax: 9,
  /** Each further shared item counts this much less than the previous one. */
  rarityDecay: 0.6,
  rarityMax: 18,
  sameVenueBonus: 3,
  max: 99,
};

export interface ScoreInput {
  /** Centered cosine similarity in [-1, 1]: 1 - ((a - c) <=> (b - c)) */
  similarity: number;
  /** Data confidence 0..1 (min of the two users' confidence). */
  confidence: number;
  /** For each shared hash: how many users have it. */
  sharedHashCounts: number[];
  totalUsers: number;
  sameVenue?: boolean;
}

export interface ScoreBreakdown {
  score: number;
  base: number;
  rarity: number;
}

export function vibeScore(input: ScoreInput): ScoreBreakdown {
  if (input.confidence <= 0) return { score: 0, base: 0, rarity: 0 }; // "Vibe Pending"
  const linear = clamp((input.similarity - SCORE.simLow) / (SCORE.simHigh - SCORE.simLow), 0, 1);
  const t = Math.pow(linear, SCORE.curve);
  const k = 1 - SCORE.confidencePenalty * (1 - clamp(input.confidence, 0, 1));
  const base = t * SCORE.baseMax * k;
  const items = input.sharedHashCounts
    .map((n) => Math.min(SCORE.rarityPerItemMax, SCORE.rarityPerHit * Math.log2(Math.max(1, input.totalUsers / Math.max(1, n)))))
    .sort((a, b) => b - a);
  const rarityRaw = items.reduce((sum, v, i) => sum + v * Math.pow(SCORE.rarityDecay, i), 0);
  const rarity = Math.min(SCORE.rarityMax, rarityRaw);
  const bonus = input.sameVenue ? SCORE.sameVenueBonus : 0;
  return {
    score: Math.min(SCORE.max, Math.round(base + rarity + bonus)),
    base,
    rarity,
  };
}

/** Confidence from how much data backs a vector (number of non-zero interests). */
export function dataConfidence(nonZeroInterests: number): number {
  if (nonZeroInterests <= 0) return 0;
  return clamp(0.5 + nonZeroInterests / 16, 0, 1);
}

/** Centered cosine similarity in plain TS (server uses pgvector; this is for tests/seed). */
export function centeredCosine(a: number[], b: number[], centroid: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] - centroid[i];
    const y = b[i] - centroid[i];
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / Math.sqrt(na * nb);
}

/** grey -> sunshine -> tomato */
export function scoreHeat(score: number): "cold" | "warm" | "hot" {
  if (score >= 75) return "hot";
  if (score >= 50) return "warm";
  return "cold";
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}
