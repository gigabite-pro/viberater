// Direct Postgres access. Locally: the pgvector docker container. On Vercel: the
// Supabase transaction pooler URL (port 6543), which needs prepare: false.
import postgres from "postgres";

const dbUrl = () => process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:54329/postgres";

function makePool(): postgres.Sql {
  return postgres(dbUrl(), {
    prepare: false,
    // Local Postgres: enough connections that /api/graph's parallel queries from a room full
    // of phones don't queue behind each other (Postgres allows 100).
    // Vercel: one instance serves several requests at once. With a single connection postgres.js
    // pipelines their queries on it, and Supabase's transaction pooler (Supavisor) leaves such
    // pipelined queries half-sent ("active", ClientRead) forever, stalling every later request.
    // A few connections per instance keep concurrent requests off each other.
    max: process.env.VERCEL ? 6 : Number(process.env.DB_POOL_MAX) || 12,
    idle_timeout: 20,
    connect_timeout: 10,
    keep_alive: 10,
    max_lifetime: 5 * 60,
    onnotice: () => {},
  });
}

// Venue Wi-Fi silently drops TCP connections; the OS takes ~10 minutes to notice, and every
// query on those sockets hangs. So `sql` is a stable proxy over a pool that a watchdog swaps
// out when a ping doesn't answer in time. (Dev keeps one per process across hot reloads.)
const g = globalThis as unknown as {
  vrPool?: postgres.Sql;
  vrSql?: postgres.Sql;
  vrWatchdog?: ReturnType<typeof setInterval>;
  vrWatchdogV?: number;
  vrPoolUrl?: string;
  vrPing?: postgres.Sql;
  vrPingUrl?: string;
};
// Bump when the watchdog changes, so a hot reload replaces the running timer.
const WATCHDOG_V = 3;

function pool(): postgres.Sql {
  // Follows DATABASE_URL: editing .env.local (e.g. cloud -> local Postgres) moves the
  // running dev server over on its next query, no restart.
  const url = dbUrl();
  if (g.vrPool && g.vrPoolUrl !== url) {
    const old = g.vrPool;
    g.vrPool = undefined;
    old.end({ timeout: 5 }).catch(() => {});
  }
  g.vrPoolUrl = url;
  return (g.vrPool ??= makePool());
}

export const sql: postgres.Sql = (g.vrSql ??= new Proxy(function () {} as unknown as postgres.Sql, {
  apply: (_t, _this, args) => (pool() as unknown as (...a: unknown[]) => unknown)(...args),
  get: (_t, prop) => {
    const p = pool() as unknown as Record<PropertyKey, unknown>;
    const v = p[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(p) : v;
  },
}));

if (!process.env.VERCEL && g.vrWatchdogV !== WATCHDOG_V) {
  if (g.vrWatchdog) clearInterval(g.vrWatchdog);
  g.vrWatchdogV = WATCHDOG_V;
  let checking = false;
  g.vrWatchdog = setInterval(async () => {
    if (checking) return;
    checking = true;
    const current = pool();
    // Ping on a connection of its own: through the main pool, a busy moment (every connection
    // running a slow query) looked like a dead network and swapped pools under load, piling up
    // connections. A dropped network path hangs this connection just the same.
    if (g.vrPing && g.vrPingUrl !== dbUrl()) {
      g.vrPing.end({ timeout: 1 }).catch(() => {});
      g.vrPing = undefined;
    }
    g.vrPingUrl = dbUrl();
    const ping = (g.vrPing ??= postgres(dbUrl(), { prepare: false, max: 1, connect_timeout: 3, keep_alive: 10, onnotice: () => {} }));
    try {
      await Promise.race([
        ping`select 1`,
        new Promise((_, reject) => setTimeout(() => reject(new Error("db ping timeout")), 3000)),
      ]);
    } catch {
      if (g.vrPing === ping) {
        g.vrPing = undefined;
        ping.end({ timeout: 1 }).catch(() => {});
      }
      if (g.vrPool === current) {
        console.warn("db: ping hung, replacing the connection pool");
        g.vrPool = makePool();
        current.end({ timeout: 5 }).catch(() => {}); // let in-flight queries finish
      }
    } finally {
      checking = false;
    }
  }, 5_000);
  g.vrWatchdog.unref?.();
}

export interface UserRow {
  id: string;
  username: string;
  name: string;
  phone: string | null;
  ig: string | null;
  discoverable: boolean;
  is_creator: boolean;
  creator_id: string | null;
  tags: string[];
  entity_hashes: string[];
  confidence: number;
  has_vibe: boolean;
}

export const USER_COLS = sql`id, username, name, phone, ig, discoverable, is_creator, creator_id,
  tags, entity_hashes, confidence, (vibe is not null) as has_vibe`;
