// Tiny in-process caches for numbers every scoring request needs but that barely move.
import { sql } from "./db";

const g = globalThis as unknown as { vrVibeUsers?: { at: number; n: Promise<number> } };
const TTL_MS = 30_000;

/** Users with a vibe vector (the rarity denominator). Cached 30 s; concurrent callers share one query. */
export function vibeUserCount(): Promise<number> {
  const hit = g.vrVibeUsers;
  if (hit && Date.now() - hit.at < TTL_MS) return hit.n;
  const n = sql<{ total: string }[]>`select count(*) as total from users where vibe is not null`.then(([r]) => Number(r.total));
  const entry = { at: Date.now(), n };
  g.vrVibeUsers = entry;
  n.catch(() => {
    if (g.vrVibeUsers === entry) g.vrVibeUsers = undefined;
  });
  return n;
}
