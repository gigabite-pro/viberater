import { describe, expect, it } from "vitest";
import {
  VIBE_DIMS, INTERESTS, genreToInterest, mapGenres, countsToPicks, picksToVector, mergePicks,
  artistKey, clientHash, pepperHash, vibeScore, centeredCosine, templateOpenerBody,
} from "../src";

describe("interests", () => {
  it("has 48 dims split 16/20/12 with unique slugs", () => {
    expect(VIBE_DIMS).toBe(48);
    const by = (c: string) => INTERESTS.filter((i) => i.category === c).length;
    expect([by("music"), by("content"), by("irl")]).toEqual([16, 20, 12]);
    expect(new Set(INTERESTS.map((i) => i.slug)).size).toBe(48);
  });
});

describe("genres", () => {
  it.each([
    ["canadian hip hop", "hiphop"], ["toronto rap", "hiphop"], ["alternative r&b", "rnb-soul"],
    ["afrobeats", "afrobeats"], ["amapiano", "afrobeats"], ["indie pop", "indie-alt"],
    ["tech house", "house-dance"], ["k-pop", "kpop-jpop"], ["reggaeton", "latin"],
    ["dance pop", "house-dance"], ["art pop", "pop"], ["filmi", "desi"],
  ])("%s -> %s", (g, slug) => expect(genreToInterest(g)).toBe(slug));
  it("reports unmapped genres", () => {
    expect(mapGenres(["hyperpop wizardry?", "rap"]).unmapped).toEqual([]);
    expect(mapGenres(["vaporwave"]).unmapped).toEqual(["vaporwave"]);
  });
});

describe("vector", () => {
  it("is unit length and deterministic", () => {
    const v = picksToVector([{ slug: "hiphop", weight: 3 }, { slug: "run-club", weight: 1 }]);
    expect(v).toHaveLength(48);
    expect(Math.hypot(...v)).toBeCloseTo(1, 3);
    expect(picksToVector([{ slug: "hiphop", weight: 3 }, { slug: "run-club", weight: 1 }])).toEqual(v);
  });
  it("merges picks keeping the max weight and dropping unknown slugs", () => {
    const m = mergePicks([{ slug: "pop", weight: 1 }], [{ slug: "pop", weight: 3 }, { slug: "nope", weight: 2 }]);
    expect(m).toEqual([{ slug: "pop", weight: 3 }]);
  });
  it("weights top genre buckets highest", () => {
    expect(countsToPicks({ hiphop: 10, pop: 4, jazz: 1 })[0]).toEqual({ slug: "hiphop", weight: 3 });
  });
});

describe("hash", () => {
  it("is stable hex and peppered differently", () => {
    const h = clientHash("spotify:artist:abc");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(clientHash("spotify:artist:abc")).toBe(h);
    expect(pepperHash("p1", h)).not.toBe(pepperHash("p2", h));
  });
});

describe("score", () => {
  const zero = new Array(48).fill(0);
  it("identical vibes + rare shared items score high, capped at 99", () => {
    const s = vibeScore({ similarity: 1, confidence: 1, sharedHashCounts: [2, 2, 3], totalUsers: 60, sameVenue: true });
    expect(s.score).toBeGreaterThanOrEqual(90);
    expect(s.score).toBeLessThanOrEqual(99);
  });
  it("opposite vibes score low, no data scores 0", () => {
    expect(vibeScore({ similarity: -0.6, confidence: 1, sharedHashCounts: [], totalUsers: 60 }).score).toBeLessThan(25);
    expect(vibeScore({ similarity: 0.9, confidence: 0, sharedHashCounts: [], totalUsers: 60 }).score).toBe(0);
  });
  it("an uncorrelated stranger lands mid-low; a broad real profile's best match can go hot", () => {
    expect(vibeScore({ similarity: -0.1, confidence: 1, sharedHashCounts: [], totalUsers: 43 }).score).toBeLessThan(45);
    // Vaibhav x Sarah on the Supabase data: S = 0.345, four items each held by 2 of 43.
    expect(vibeScore({ similarity: 0.345, confidence: 1, sharedHashCounts: [2, 2, 2, 2], totalUsers: 43 }).score).toBeGreaterThanOrEqual(75);
  });
  it("more shared rare items score higher, with diminishing returns", () => {
    const at = (n: number) =>
      vibeScore({ similarity: 0.2, confidence: 1, sharedHashCounts: new Array(n).fill(2), totalUsers: 43 });
    expect(at(2).score).toBeGreaterThan(at(1).score);
    expect(at(4).score).toBeGreaterThan(at(2).score);
    expect(at(1).rarity).toBeGreaterThan(at(4).rarity - at(3).rarity);
    expect(at(10).rarity).toBeLessThanOrEqual(18);
  });
  it("centered cosine matches identical vectors", () => {
    const a = picksToVector([{ slug: "hiphop", weight: 3 }]);
    expect(centeredCosine(a, a, zero)).toBeCloseTo(1);
  });
});

describe("opener", () => {
  it("uses shared items", () => {
    expect(templateOpenerBody(["Kaytranada"])).toContain("Kaytranada");
  });
});

describe("artistKey", () => {
  it("normalizes names and matches the seed's toLowerCase keys", () => {
    expect(artistKey("  Jamie   xx ")).toBe("jamie xx");
    for (const n of ["Kaytranada", "Fred again..", "Jamie xx", "Channel Tres"]) expect(artistKey(n)).toBe(n.toLowerCase());
    expect(artistKey("Beyoncé")).toBe("beyoncé");
  });
});
