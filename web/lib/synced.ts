// Storage for synced Spotify / YouTube data (table synced_items, migration 0006).
// Each sync replaces that provider's rows for the user. Never logged.
import type { SyncedArtist, SyncedChannel, SyncedTrack, SyncProvider } from "@viberater/shared";
import { sql } from "./db";

type Kind = "artist" | "track" | "channel";
interface Row {
  user_id: string;
  provider: SyncProvider;
  kind: Kind;
  ext_id: string;
  name: string;
  rank: number;
  meta: Record<string, unknown>;
}

export async function storeSynced(
  userId: string,
  provider: SyncProvider,
  data: { artists?: SyncedArtist[]; tracks?: SyncedTrack[]; channels?: SyncedChannel[] },
): Promise<number> {
  const rows: Row[] = [];
  const push = (kind: Kind, items: { id: string; name: string }[], meta: (i: never) => Record<string, unknown>) => {
    const seen = new Set<string>();
    items.forEach((item, rank) => {
      if (seen.has(item.id)) return;
      seen.add(item.id);
      rows.push({ user_id: userId, provider, kind, ext_id: item.id, name: item.name, rank, meta: meta(item as never) });
    });
  };
  push("artist", data.artists ?? [], (a: SyncedArtist) => (a.genres?.length ? { genres: a.genres } : {}));
  push("track", data.tracks ?? [], (t: SyncedTrack) => ({ artists: t.artists, ...(t.album ? { album: t.album } : {}) }));
  push("channel", data.channels ?? [], () => ({}));

  await sql.begin(async (tx) => {
    await tx`delete from synced_items where user_id = ${userId} and provider = ${provider}`;
    if (rows.length) {
      await tx`insert into synced_items ${tx(
        rows.map((r) => ({ ...r, meta: tx.json(r.meta as never) })),
        "user_id", "provider", "kind", "ext_id", "name", "rank", "meta",
      )}`;
    }
  });
  return rows.length;
}

/** For the Privacy Receipt: how many synced items the server holds for this user. */
export async function syncedCounts(userId: string): Promise<{ artists: number; tracks: number; channels: number }> {
  const rows = await sql<{ kind: Kind; n: number }[]>`
    select kind, count(*)::int as n from synced_items where user_id = ${userId} group by kind`;
  const n = (k: Kind) => rows.find((r) => r.kind === k)?.n ?? 0;
  return { artists: n("artist"), tracks: n("track"), channels: n("channel") };
}
