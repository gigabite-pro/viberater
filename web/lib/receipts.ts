// "Vibe receipts": allowlisted senders in your inbox -> interests, by a fixed table (no
// model, no subjects). Counts raise the weight: a few receipts = 2, a habit (5+) = 3.
import type { InterestPick } from "@viberater/shared";
import type { ReceiptSource } from "./composio";

const RECEIPT_INTERESTS: Record<string, string[]> = {
  Strava: ["run-club", "fitness", "cycling"],
  Beli: ["food", "coffee"],
  Ticketmaster: ["live-music"],
  "Live Nation": ["live-music"],
  DICE: ["live-music", "nightlife"],
  "Resident Advisor": ["techno-rave", "nightlife", "live-music"],
  Eventbrite: ["live-music"],
  ClassPass: ["fitness", "yoga-pilates"],
  OpenTable: ["food"],
  Resy: ["food"],
  Goodreads: ["books"],
  Letterboxd: ["film-tv"],
  AllTrails: ["outdoors"],
};

export function receiptPicks(sources: ReceiptSource[]): InterestPick[] {
  const best = new Map<string, InterestPick["weight"]>();
  for (const s of sources) {
    const slugs = RECEIPT_INTERESTS[s.label] ?? [];
    slugs.forEach((slug, i) => {
      // primary interest of a sender gets the full weight, secondary ones one less
      const base: InterestPick["weight"] = s.count >= 5 ? 3 : 2;
      const w = Math.max(1, base - (i === 0 ? 0 : 1)) as InterestPick["weight"];
      best.set(slug, Math.max(best.get(slug) ?? 0, w) as InterestPick["weight"]);
    });
  }
  return [...best].map(([slug, weight]) => ({ slug, weight }));
}
