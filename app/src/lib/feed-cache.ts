// On-device cache of the last successful Spotify/YouTube fetch (names + ids only).
// Composio's managed YouTube app shares a Google quota across all its customers, so a
// re-sync can hit "quota exceeded"; the cached feed keeps the sync working. Stored only
// on this phone (SecureStore), never on the server. Compact [id, name] pairs keep each
// key under SecureStore's ~2KB comfort zone.
import * as SecureStore from "expo-secure-store";
import type { SyncedArtist, SyncedChannel, SyncProvider } from "@viberater/shared";
import { getSession } from "./session";

// Per account: a second person signing in on this phone must never get the first one's feed.
const key = (p: SyncProvider) => `vr.feed.${p}.${(getSession()?.userId ?? "anon").replace(/[^A-Za-z0-9_-]/g, "")}.v2`;

export async function saveFeed(p: SyncProvider, rows: SyncedArtist[] | SyncedChannel[]): Promise<void> {
  const compact = rows.slice(0, 30).map((r) => [r.id, r.name.slice(0, 40)]);
  try {
    await SecureStore.setItemAsync(key(p), JSON.stringify(compact));
  } catch {
    // cache is best-effort
  }
}

export async function loadFeed(p: SyncProvider): Promise<{ id: string; name: string }[]> {
  try {
    const raw = await SecureStore.getItemAsync(key(p));
    if (!raw) return [];
    return (JSON.parse(raw) as [string, string][]).map(([id, name]) => ({ id, name }));
  } catch {
    return [];
  }
}
