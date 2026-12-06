// Spotify + YouTube sync (via Composio, through /api/sync/*). Types only.
// The server stores real (non-placeholder) results in `synced_items`.

export type SyncProvider = "spotify" | "youtube";
export const SYNC_PROVIDERS: readonly SyncProvider[] = ["spotify", "youtube"];

/** Max items per list the proxy returns for the server-built demo profile (web/lib/demo.ts). */
export const SYNC_ITEM_CAP = 30;
/** Phone sync caps: top artists merged across time ranges + followed + recently played. */
export const SYNC_ARTIST_CAP = 50;
export const SYNC_TRACK_CAP = 50;
/** YouTube subscriptions, paged 50 at a time. */
export const SYNC_CHANNEL_CAP = 100;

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

/**
 * What a real fetch could read, for honest in-app copy. Spotify: per-source counts, or
 * "no_scope" when the connection wasn't granted that permission (reconnect to add it).
 * YouTube: `fromLogs` = the live call hit the shared quota and this is the user's last
 * good result from Composio's own logs.
 */
export interface SyncFetchDetail {
  shortTerm?: number;
  mediumTerm?: number;
  longTerm?: number;
  recentlyPlayed?: number | "no_scope";
  followed?: number | "no_scope";
  pages?: number;
  fromLogs?: boolean;
}

export type SyncFetchResponse =
  | { provider: "spotify"; placeholder: boolean; artists: SyncedArtist[]; tracks: SyncedTrack[]; detail?: SyncFetchDetail }
  | { provider: "youtube"; placeholder: boolean; channels: SyncedChannel[]; detail?: SyncFetchDetail };

export interface SyncConnectResponse {
  provider: SyncProvider;
  placeholder: boolean;
  /** Open this in the phone browser. Null when already connected or in placeholder mode. */
  redirectUrl: string | null;
  alreadyConnected: boolean;
}

/**
 * One connection's state at Composio. "failed" carries a reason the app can show
 * ("denied" = the person said no on the consent screen).
 */
export type ConnectionState = "active" | "pending" | "failed" | "expired" | "none";
export interface ConnectionDetail {
  state: ConnectionState;
  reason?: "denied" | "error";
}

export interface SyncStatusResponse {
  placeholder: boolean;
  connected: Record<SyncProvider, boolean>;
  /** Per provider; absent on old servers. */
  detail?: Partial<Record<SyncProvider, ConnectionDetail>>;
}
