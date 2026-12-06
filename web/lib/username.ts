// Friendly connect codes: a person's first name ("sarah"), with a short number only when
// that name is taken ("sarah2"). Provisional accounts start as viber<hex> and get upgraded
// once we know their name.
import { sql } from "@/lib/db";

const PROVISIONAL = /^viber[0-9a-f]{4,8}$/;

export function nameBase(name: string, fallback = "viber"): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return first.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "").slice(0, 12) || fallback;
}

/** First free code for this name: base, base2, base3, … (random suffix as a last resort). */
export async function pickUsername(name: string, fallback = "viber"): Promise<string> {
  const base = nameBase(name, fallback);
  const rows = await sql<{ username: string }[]>`
    select username from users
     where username like ${`${base}%`} and (username = ${base} or username ~ ${`^${base}[0-9]{1,3}$`})`;
  const taken = new Set(rows.map((r) => r.username));
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n++) if (!taken.has(`${base}${n}`)) return `${base}${n}`;
  return `${base}${Date.now() % 100000}`;
}

/**
 * Runs an insert that uses a fresh username, retrying when a concurrent sign-up with the same
 * first name grabbed it first (at scale, two "Emma"s joining in the same second collided and
 * one got a 500). The last try uses a random suffix.
 */
export async function withFreshUsername<T>(name: string, fallback: string, insert: (username: string) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const username =
      attempt < 3 ? await pickUsername(name, fallback) : `${nameBase(name, fallback)}${Math.floor(1000 + Math.random() * 99000)}`;
    try {
      return await insert(username);
    } catch (err) {
      const e = err as { code?: string; constraint_name?: string };
      if (attempt >= 3 || e.code !== "23505" || e.constraint_name !== "users_username_key") throw err;
    }
  }
}

/** Swap a provisional viber<hex> code for a first-name code once the name is known. */
export async function upgradeUsername(userId: string, current: string, name: string): Promise<string> {
  if (!PROVISIONAL.test(current) || !name.trim()) return current;
  const next = await pickUsername(name);
  try {
    await sql`update users set username = ${next} where id = ${userId} and username = ${current}`;
    return next;
  } catch {
    return current; // lost a race for that name; keep the old code
  }
}
