import { pepperHash } from "@viberater/shared";

function getPepper(): string {
  const p = process.env.HASH_PEPPER;
  if (p) return p;
  if (process.env.VERCEL_ENV === "production") throw new Error("HASH_PEPPER missing");
  return "dev-pepper-not-secret";
}

export function pepper(clientHash: string): string {
  return pepperHash(getPepper(), clientHash);
}

/** Server-side identity hash for a Google email (login + calendar co-attendee matching). */
export function emailHash(email: string): string {
  return pepperHash(getPepper(), `email:${email.trim().toLowerCase()}`);
}

/** Stateless proof that the server suggested `targetId` to `userId` (calendar accept). */
export function pairToken(kind: string, userId: string, targetId: string): string {
  return pepperHash(getPepper(), `${kind}|${userId}|${targetId}`).slice(0, 32);
}
