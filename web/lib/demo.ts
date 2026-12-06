// Demo accounts (users.simulate_extras): the server builds the item list itself, so it is
// also the source of the item NAMES the phone needs to decode "You both love X".
// Order = YouTube channels (live, or Composio-log fallback) then the simulated items.
// Held in memory only (10 min), never written anywhere.
import { entityId, SIMULATED_ITEMS } from "@viberater/shared";
import { fetchYoutubeChannels } from "./composio";

const cache = new Map<string, { at: number; items: { key: string; name: string }[] }>();
const TTL_MS = 10 * 60_000;

export async function demoItems(userId: string): Promise<{ key: string; name: string }[]> {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.items;
  const channels = await fetchYoutubeChannels(userId).catch(() => []);
  const items = [
    ...channels.map((c) => ({ key: entityId.youtubeChannel(c.id), name: c.name })),
    ...SIMULATED_ITEMS,
  ];
  cache.set(userId, { at: Date.now(), items });
  return items;
}
