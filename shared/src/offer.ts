// The fan-facing offer, worded once so every text, page, app screen and the product video
// say the same thing: join the creator's community on Vibe-Rater -> 20% off at her event.
// The perk unlocks when a fan joins (ticket) / checks in; the bump photo is the bonus moment.

/** Default perk title for a creator event (lures.perk_title). */
export const OFFER_PERK = "20% off at the event";

/** Short badge / chip. */
export const OFFER_BADGE = "🎟️ 20% off for Vibe-Rater members";

/** Long line: "Join Maya's community on Vibe-Rater and get 20% off at her event." */
export function offerLong(creatorFirstName?: string | null): string {
  const who = creatorFirstName?.trim() ? `${creatorFirstName.trim()}'s` : "the creator's";
  return `Join ${who} community on Vibe-Rater and get 20% off at her event.`;
}

/** SMS-friendly line: "Join on Vibe-Rater → 20% off at HackAI x Stan meetup". */
export function offerSms(event?: string | null): string {
  return `Join on Vibe-Rater → 20% off at ${event?.trim() || "her next meetup"}`;
}
