// Spotify + YouTube sync (via Composio, through /api/sync/*). Types only.
// The server stores real (non-placeholder) results in `synced_items`.

export type SyncProvider = "spotify" | "youtube";
export const SYNC_PROVIDERS: readonly SyncProvider[] = ["spotify", "youtube"];

/** Max items per provider the proxy returns (matches the ~30 prompt cap). */
export const SYNC_ITEM_CAP = 30;

export interface SyncedArtist {
  /** Spotify artist id (stable). */
  id: string;
  name: string;
  genres?: string[];
}

export interface SyncedTrack {
  /** Spotify track id. */
  id: string;
  name: string;
  /** Credited artist names, main artist first. */
  artists: string[];
  album?: string;
}

export interface SyncedChannel {
  /** YouTube channel id (stable, `UC...`). */
  id: string;
  name: string;
}

export type SyncFetchResponse =
  | { provider: "spotify"; placeholder: boolean; artists: SyncedArtist[]; tracks: SyncedTrack[] }
  | { provider: "youtube"; placeholder: boolean; channels: SyncedChannel[] };

export interface SyncConnectResponse {
  provider: SyncProvider;
  placeholder: boolean;
  /** Open this in the phone browser. Null when already connected or in placeholder mode. */
  redirectUrl: string | null;
  alreadyConnected: boolean;
}

export interface SyncStatusResponse {
  placeholder: boolean;
  connected: Record<SyncProvider, boolean>;
}
