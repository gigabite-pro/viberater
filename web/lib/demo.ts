// Demo accounts (users.simulate_extras): the server builds the item list itself, so it is
// also the source of the item NAMES the phone needs to decode "You both love X".
// Order = YouTube channels (live, or Composio-log fallback), Spotify top artists, then the
// simulated items. Artists use the same key as the phone (`artistKey(name)`), so one artist
// is one hash across synced, typed and seeded data.
// Held in memory only (10 min), never written anywhere.
import { artistKey, entityId, SIMULATED_ITEMS } from "@viberater/shared";
import { fetchSpotifyArtists, fetchYoutubeChannels } from "./composio";
import { sql } from "./db";
import { fetchHevyPublic } from "./integrations/hevy";

const cache = new Map<string, { at: number; items: { key: string; name: string }[] }>();
const TTL_MS = 10 * 60_000;

export async function demoItems(userId: string): Promise<{ key: string; name: string }[]> {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.items;
  const [channels, artists, hevy] = await Promise.all([
    fetchYoutubeChannels(userId).catch(() => []),
    fetchSpotifyArtists(userId).catch(() => []),
    sql<{ hevy_username: string | null }[]>`select hevy_username from users where id = ${userId}`
      .then(([r]) => (r?.hevy_username ? fetchHevyPublic(r.hevy_username) : null))
      .catch(() => null),
  ]);
  // A real Hevy (public workout count) replaces the simulated Hevy routine.
  const simulated = hevy ? SIMULATED_ITEMS.filter((i) => !i.key.startsWith("hevy:")) : SIMULATED_ITEMS;
  const items = [
    ...channels.map((c) => ({ key: entityId.youtubeChannel(c.id), name: c.name })),
    ...artists.map((a) => ({ key: entityId.spotifyArtist(artistKey(a.name)), name: a.name })),
    ...(hevy ? [hevy.item] : []),
    ...simulated,
  ];
  cache.set(userId, { at: Date.now(), items });
  return items;
}
