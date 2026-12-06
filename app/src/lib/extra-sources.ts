// Results from /connect-more, kept for "Sync my vibe" to merge. In memory + SecureStore
// (one key per source: SecureStore values should stay under ~2KB, so items are capped).
//
// MERGE HOOK for the sync flow:
//   const extra = await getExtraSources();            // ExtraSourceResult[]
//   picks:    mergePicks(manual, modelPicks, ...extra.map((s) => s.picks))
//   entities: ...extra.flatMap((s) => s.items)          // {key, name}; hash with clientHash(key)
// Keys are already namespaced (strava:club:…, film:tmdb:…, hevy:exercise:…, duolingo:lang:…,
// steps:tier:…, field:…), so they dedupe cleanly with the existing entity list.
import * as SecureStore from "expo-secure-store";
import type { ExtraSource, ExtraSourceResult } from "./integrations-api";

const SOURCES: ExtraSource[] = ["strava", "hevy", "letterboxd", "duolingo", "steps", "field"];
const STORE_ITEMS = 12;
const keyFor = (s: ExtraSource) => `vr.extra.${s}.v1`;

let cache: Map<ExtraSource, ExtraSourceResult> | null = null;

async function load(): Promise<Map<ExtraSource, ExtraSourceResult>> {
  if (cache) return cache;
  const next = new Map<ExtraSource, ExtraSourceResult>();
  for (const s of SOURCES) {
    try {
      const raw = await SecureStore.getItemAsync(keyFor(s));
      if (raw) next.set(s, JSON.parse(raw) as ExtraSourceResult);
    } catch {
      // Corrupt or unreadable entry: treat as not connected.
    }
  }
  cache = next;
  return next;
}

/** Everything connected on /connect-more, in a stable source order. */
export async function getExtraSources(): Promise<ExtraSourceResult[]> {
  const map = await load();
  return SOURCES.flatMap((s) => (map.has(s) ? [map.get(s)!] : []));
}

export async function saveExtraSource(result: ExtraSourceResult): Promise<void> {
  const map = await load();
  const trimmed: ExtraSourceResult = {
    ...result,
    items: result.items.slice(0, STORE_ITEMS).map((i) => ({ key: i.key.slice(0, 120), name: i.name.slice(0, 60) })),
  };
  map.set(result.source, trimmed);
  await SecureStore.setItemAsync(keyFor(result.source), JSON.stringify(trimmed));
}

export async function removeExtraSource(source: ExtraSource): Promise<void> {
  const map = await load();
  map.delete(source);
  await SecureStore.deleteItemAsync(keyFor(source));
}
