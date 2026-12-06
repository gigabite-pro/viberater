// Composio pass-through for Spotify + YouTube + Google Calendar (REST v3.1, plain fetch, no SDK).
// Google Calendar doubles as "Continue with Google": GOOGLECALENDAR_GET_CURRENT_USER gives
// the signup identity (Composio is not an identity provider itself).
//
// PRIVACY RULES for this file: nothing fetched here is stored, cached or logged (the only
// in-memory cache is which Composio connected-account id is active, for a minute).
// Errors are thrown as HttpError codes only, never with response bodies (they can
// contain listening data or tokens).
//
// Placeholder mode: a provider with no COMPOSIO_API_KEY or no auth config id
// "connects" instantly and serves the Toronto fixtures below, so demos never break.
import {
  SYNC_ARTIST_CAP, SYNC_CHANNEL_CAP, SYNC_ITEM_CAP, SYNC_TRACK_CAP,
  type ConnectionDetail, type SyncedArtist, type SyncedChannel, type SyncedTrack, type SyncFetchDetail, type SyncProvider,
} from "@viberater/shared";
import { HttpError } from "./http";

const BASE = (process.env.COMPOSIO_BASE_URL ?? "https://backend.composio.dev/api/v3.1").replace(/\/$/, "");

/** Sync providers (shared with the app) plus Google Calendar, which is server-internal. */
type Toolkit = SyncProvider | "google" | "gmail";
const SYNC_PROVIDERS: SyncProvider[] = ["spotify", "youtube"];

const PROVIDERS: Record<Toolkit, { toolkit: string; authConfigEnv: string; versionEnv: string }> = {
  spotify: {
    toolkit: "spotify",
    authConfigEnv: "COMPOSIO_SPOTIFY_AUTH_CONFIG_ID",
    versionEnv: "COMPOSIO_TOOLKIT_VERSION_SPOTIFY",
  },
  youtube: {
    toolkit: "youtube",
    authConfigEnv: "COMPOSIO_YOUTUBE_AUTH_CONFIG_ID",
    versionEnv: "COMPOSIO_TOOLKIT_VERSION_YOUTUBE",
  },
  google: {
    toolkit: "googlecalendar",
    authConfigEnv: "COMPOSIO_GOOGLE_AUTH_CONFIG_ID",
    versionEnv: "COMPOSIO_TOOLKIT_VERSION_GOOGLECALENDAR",
  },
  gmail: {
    toolkit: "gmail",
    authConfigEnv: "COMPOSIO_GMAIL_AUTH_CONFIG_ID",
    versionEnv: "COMPOSIO_TOOLKIT_VERSION_GMAIL",
  },
};

function apiKey(): string | undefined {
  return process.env.COMPOSIO_API_KEY || undefined;
}

function authConfigId(provider: Toolkit): string | undefined {
  return process.env[PROVIDERS[provider].authConfigEnv] || undefined;
}

/** Real Composio for this provider? If false, the routes serve placeholder fixtures. */
export function composioConfigured(provider: Toolkit): boolean {
  return Boolean(apiKey() && authConfigId(provider));
}

async function composio<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: { "x-api-key": apiKey() ?? "", "content-type": "application/json" },
      body: init.body ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new HttpError(502, "composio_unreachable");
  }
  if (!res.ok) {
    // Status only. The body can echo user data or tokens.
    console.warn(`composio ${path.split("?")[0]} -> ${res.status}`);
    throw new HttpError(502, res.status === 401 || res.status === 403 ? "composio_auth" : "composio_error");
  }
  return (await res.json()) as T;
}

// ---------------------------------------------------------------- connections

interface ConnectedAccount {
  id: string;
  status: string; // INITIALIZING | INITIATED | ACTIVE | FAILED | EXPIRED | INACTIVE | REVOKED
  is_disabled?: boolean;
  toolkit?: { slug?: string };
  auth_config?: { id?: string };
  status_reason?: string | null;
  created_at?: string;
  /** OAuth details Composio keeps; we only ever read `scope` (granted scopes). */
  data?: { scope?: unknown };
}

/** Every connected account (any status) this user has on these providers' auth configs, newest first. */
async function accountsFor(userId: string, providers: Toolkit[]): Promise<ConnectedAccount[]> {
  const live = providers.filter(composioConfigured);
  if (!live.length) return [];
  const q = new URLSearchParams({ user_ids: userId, limit: "50" });
  for (const p of live) q.append("auth_config_ids", authConfigId(p)!);
  const { items } = await composio<{ items: ConnectedAccount[] }>(`/connected_accounts?${q}`);
  return [...items].sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
}

const isActive = (a: ConnectedAccount) => a.status === "ACTIVE" && !a.is_disabled;

/**
 * The newest ACTIVE account per (provider, user), remembered for a minute so tool calls can
 * name it explicitly (`connected_account_id`): deterministic even if the user ever holds two
 * connections (e.g. after switching an auth config from managed to our own OAuth app).
 */
const activeCache = new Map<string, { at: number; account: ConnectedAccount | null }>();
const ACTIVE_TTL_MS = 60_000;

function remember(userId: string, provider: Toolkit, accounts: ConnectedAccount[]) {
  const account = accounts.find((a) => a.auth_config?.id === authConfigId(provider) && isActive(a)) ?? null;
  activeCache.set(`${provider}:${userId}`, { at: Date.now(), account });
  return account;
}

export function forgetConnection(userId: string, provider: Toolkit) {
  activeCache.delete(`${provider}:${userId}`);
}

async function activeAccount(userId: string, provider: Toolkit): Promise<ConnectedAccount | null> {
  const hit = activeCache.get(`${provider}:${userId}`);
  if (hit && Date.now() - hit.at < ACTIVE_TTL_MS) return hit.account;
  return remember(userId, provider, await accountsFor(userId, [provider]));
}

/** Scopes the provider actually granted this connection, or null when Composio doesn't say. */
async function grantedScopes(userId: string, provider: Toolkit): Promise<string[] | null> {
  const scope = (await activeAccount(userId, provider).catch(() => null))?.data?.scope;
  if (typeof scope === "string") return scope.split(/[\s,]+/).filter(Boolean);
  if (Array.isArray(scope)) return scope.filter((x): x is string => typeof x === "string");
  return null;
}

function detailOf(accounts: ConnectedAccount[], provider: Toolkit): ConnectionDetail {
  const mine = accounts.filter((a) => a.auth_config?.id === authConfigId(provider));
  if (mine.some(isActive)) return { state: "active" };
  const newest = mine[0];
  if (!newest) return { state: "none" };
  const reason = newest.status_reason ?? "";
  switch (newest.status) {
    case "INITIALIZING":
    case "INITIATED":
      return { state: "pending" };
    case "FAILED":
      return { state: "failed", reason: /denied|access_denied|cancel/i.test(reason) ? "denied" : "error" };
    case "EXPIRED":
      // A link that was created but never opened expires too: that's "never connected".
      return /before authorization/i.test(reason) ? { state: "none" } : { state: "expired" };
    default:
      return { state: "expired" }; // INACTIVE / REVOKED / disabled
  }
}

/** Per-provider connection state (placeholder providers report active: fixtures serve them). */
export async function connectionDetails(userId: string): Promise<Record<SyncProvider, ConnectionDetail>> {
  const accounts = await accountsFor(userId, SYNC_PROVIDERS);
  const out = {} as Record<SyncProvider, ConnectionDetail>;
  for (const p of SYNC_PROVIDERS) {
    if (!composioConfigured(p)) out[p] = { state: "active" };
    else {
      remember(userId, p, accounts);
      out[p] = detailOf(accounts, p);
    }
  }
  return out;
}

/** Which providers have an ACTIVE connected account for this user. */
export async function connectionStatus(userId: string): Promise<Record<SyncProvider, boolean>> {
  const d = await connectionDetails(userId);
  return { spotify: d.spotify.state === "active", youtube: d.youtube.state === "active" };
}

/**
 * Drop this user's connections on a provider's auth config, so a fresh consent can replace
 * them (Composio's link() refuses a second ACTIVE account on one auth config). Used for
 * "Reconnect": a revoked token, or to grant scopes added to the auth config later.
 */
export async function dropConnections(userId: string, provider: Toolkit): Promise<number> {
  const mine = (await accountsFor(userId, [provider])).filter((a) => a.auth_config?.id === authConfigId(provider));
  for (const a of mine) await composio(`/connected_accounts/${encodeURIComponent(a.id)}`, { method: "DELETE" });
  forgetConnection(userId, provider);
  return mine.length;
}

/**
 * Hosted Connect Link for this user. `callbackUrl` must be https (or http in local
 * dev): custom schemes like exp:// are not documented as accepted, so the app's deep
 * link goes through /api/sync/callback, which 302s back into the app.
 */
export async function createConnectLink(userId: string, provider: Toolkit, callbackUrl?: string): Promise<string> {
  forgetConnection(userId, provider);
  const res = await composio<{ redirect_url?: string }>("/connected_accounts/link", {
    body: { auth_config_id: authConfigId(provider), user_id: userId, ...(callbackUrl ? { callback_url: callbackUrl } : {}) },
  });
  if (!res.redirect_url) throw new HttpError(502, "composio_no_link");
  return res.redirect_url;
}

// ---------------------------------------------------------------- tools

/**
 * Tool failures, classified from the provider's error text (never logged or returned):
 *   <p>_quota            shared/daily quota (Composio's managed YouTube app)
 *   <p>_scope            the connection lacks a permission (reconnect after adding the scope)
 *   spotify_not_allowlisted  Spotify app in Development Mode, user not on its allowlist
 *   <p>_reauth           token revoked/expired: reconnect
 *   youtube_no_channel   the Google account has no YouTube channel (so no subscriptions)
 */
function classifyToolError(provider: Toolkit, text: string): HttpError {
  if (/quota|rateLimitExceeded|userRateLimit|\b429\b/i.test(text)) return new HttpError(429, `${provider}_quota`);
  if (provider === "spotify" && /not be registered|not registered|developer\.spotify\.com\/dashboard|user may not/i.test(text)) {
    return new HttpError(403, "spotify_not_allowlisted");
  }
  if (/insufficient (client )?scope|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions/i.test(text)) {
    return new HttpError(403, `${provider}_scope`);
  }
  if (provider === "youtube" && /youtubeSignupRequired|subscriberNotFound|channelNotFound/i.test(text)) {
    return new HttpError(404, "youtube_no_channel");
  }
  if (/invalid_grant|invalid access token|token (has )?(expired|been revoked)|UNAUTHENTICATED|"status":\s*401|\b401\b/i.test(text)) {
    return new HttpError(401, `${provider}_reauth`);
  }
  return new HttpError(502, "composio_tool_failed");
}

async function executeTool(provider: Toolkit, slug: string, userId: string, args: Record<string, unknown>): Promise<unknown> {
  // v3.1 runs `latest` when no version is sent. Pin with COMPOSIO_TOOLKIT_VERSION_* if
  // a toolkit update ever changes the output shape mid-demo.
  const version = process.env[PROVIDERS[provider].versionEnv] || undefined;
  const account = await activeAccount(userId, provider).catch(() => null);
  const res = await composio<{ data?: unknown; successful?: boolean; error?: unknown }>(`/tools/execute/${slug}`, {
    body: {
      user_id: userId,
      ...(account ? { connected_account_id: account.id } : {}),
      arguments: args,
      ...(version ? { version } : {}),
    },
  });
  if (!res.successful) {
    // `error` text is never logged or returned; only classified.
    const text = typeof res.error === "string" ? res.error : JSON.stringify(res.error ?? "");
    const err = classifyToolError(provider, text);
    console.warn(`composio tool ${slug} -> ${err.code}`);
    if (err.status === 401) forgetConnection(userId, provider);
    throw err;
  }
  return res.data;
}

/** Composio's `data` wrapping isn't documented per tool: find the first `items` array. */
function findItems(data: unknown, depth = 0): unknown[] {
  if (!data || typeof data !== "object" || depth > 3) return [];
  const obj = data as Record<string, unknown>;
  if (Array.isArray(obj.items)) return obj.items;
  for (const key of ["response_data", "data", "body", "result", "artists"]) {
    const found = findItems(obj[key], depth + 1);
    if (found.length) return found;
  }
  return [];
}

const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v : undefined);

function parseArtist(raw: unknown): SyncedArtist | null {
  const a = raw as { id?: unknown; name?: unknown; genres?: unknown };
  const id = str(a?.id);
  const name = str(a?.name);
  if (!id || !name) return null;
  // `genres` is deprecated by Spotify and often empty for Dev Mode apps; the model covers the gap.
  const genres = Array.isArray(a.genres) ? a.genres.filter((g): g is string => typeof g === "string").slice(0, 10) : [];
  return genres.length ? { id, name, genres } : { id, name };
}

function parseTrack(raw: unknown): SyncedTrack | null {
  const t = raw as { id?: unknown; name?: unknown; artists?: unknown; album?: { name?: unknown } };
  const id = str(t?.id);
  const name = str(t?.name);
  if (!id || !name) return null;
  const artists = Array.isArray(t.artists)
    ? t.artists.map((a) => str((a as { name?: unknown })?.name)).filter((n): n is string => Boolean(n))
    : [];
  const album = str(t.album?.name);
  return album ? { id, name, artists, album } : { id, name, artists };
}

/** Main artists of tracks as artist entries (id from the track's first credited artist). */
function trackArtists(raws: unknown[]): SyncedArtist[] {
  const out: SyncedArtist[] = [];
  for (const raw of raws) {
    const first = (raw as { artists?: unknown })?.artists;
    const a = Array.isArray(first) ? parseArtist(first[0]) : null;
    if (a) out.push(a);
  }
  return out;
}

const nameKey = (n: string) => n.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Ranked merge: each list adds weight × (1 − position/length) per artist, so an artist in
 * your medium AND long-term top lists outranks a one-week fling. Deduped by normalized name
 * (the phone hashes artists by name too).
 */
function rankArtists(lists: { weight: number; items: SyncedArtist[] }[], cap: number): SyncedArtist[] {
  const score = new Map<string, { artist: SyncedArtist; score: number; first: number }>();
  let order = 0;
  for (const { weight, items } of lists) {
    items.forEach((a, i) => {
      const k = nameKey(a.name);
      const s = weight * (1 - i / Math.max(items.length, 1));
      const hit = score.get(k);
      if (hit) {
        hit.score += s;
        if (!hit.artist.genres?.length && a.genres?.length) hit.artist = { ...hit.artist, genres: a.genres };
      } else score.set(k, { artist: a, score: s, first: order++ });
    });
  }
  return [...score.values()].sort((x, y) => y.score - x.score || x.first - y.first).slice(0, cap).map((x) => x.artist);
}

/** Top artists, one time range (the server-built demo profile uses medium_term, 30). */
export async function fetchSpotifyArtists(userId: string, timeRange = "medium_term", limit = SYNC_ITEM_CAP): Promise<SyncedArtist[]> {
  const data = await executeTool("spotify", "SPOTIFY_GET_USER_S_TOP_ARTISTS", userId, { time_range: timeRange, limit });
  return findItems(data).map(parseArtist).filter((a): a is SyncedArtist => a !== null).slice(0, limit);
}

export async function fetchSpotifyTracks(userId: string, timeRange = "medium_term", limit = SYNC_ITEM_CAP): Promise<SyncedTrack[]> {
  const data = await executeTool("spotify", "SPOTIFY_GET_USER_S_TOP_TRACKS", userId, { time_range: timeRange, limit });
  return findItems(data).map(parseTrack).filter((t): t is SyncedTrack => t !== null).slice(0, limit);
}

/**
 * Everything Spotify lets this connection read, merged: top artists over the last 4 weeks,
 * 6 months and all time (short_term is often empty for light listeners), followed artists
 * and recently played (only when the connection was granted those scopes), and top songs.
 * Fails only if NO artist list could be read (so "not allowlisted" still surfaces).
 */
export async function fetchSpotifyTaste(
  userId: string,
): Promise<{ artists: SyncedArtist[]; tracks: SyncedTrack[]; detail: SyncFetchDetail }> {
  const scopes = await grantedScopes(userId, "spotify");
  const may = (s: string) => scopes === null || scopes.includes(s);
  const optional = <T,>(scope: string, run: () => Promise<T[]>): Promise<T[] | "no_scope"> =>
    may(scope)
      ? run().catch((e: unknown) => {
          if (e instanceof HttpError && e.code === "spotify_scope") return "no_scope" as const;
          throw e;
        })
      : Promise.resolve("no_scope" as const);

  const [short, medium, long, tShort, tMedium, followed, recent] = await Promise.allSettled([
    fetchSpotifyArtists(userId, "short_term", 50),
    fetchSpotifyArtists(userId, "medium_term", 50),
    fetchSpotifyArtists(userId, "long_term", 50),
    fetchSpotifyTracks(userId, "short_term", 50),
    fetchSpotifyTracks(userId, "medium_term", 50),
    optional("user-follow-read", async () => {
      const data = await executeTool("spotify", "SPOTIFY_GET_FOLLOWED_ARTISTS", userId, { type: "artist", limit: 50 });
      return findItems(data).map(parseArtist).filter((a): a is SyncedArtist => a !== null);
    }),
    optional("user-read-recently-played", async () =>
      findItems(await executeTool("spotify", "SPOTIFY_GET_RECENTLY_PLAYED_TRACKS", userId, { limit: 50 }))
        .map((x) => (x as { track?: unknown })?.track)
        .filter(Boolean),
    ),
  ]);
  const ranges = [short, medium, long];
  if (ranges.every((r) => r.status === "rejected")) throw (medium as PromiseRejectedResult).reason;
  const ok = <T,>(r: PromiseSettledResult<T[]>): T[] => (r.status === "fulfilled" ? r.value : []);
  const opt = <T,>(r: PromiseSettledResult<T[] | "no_scope">): T[] | "no_scope" =>
    r.status === "fulfilled" ? r.value : [];

  const followedList = opt(followed);
  const recentRaw = opt(recent);
  const recentTracks = recentRaw === "no_scope" ? [] : recentRaw.map(parseTrack).filter((t): t is SyncedTrack => t !== null);
  const artists = rankArtists(
    [
      { weight: 1.2, items: ok(medium) },
      { weight: 1.0, items: ok(short) },
      { weight: 0.9, items: ok(long) },
      { weight: 0.6, items: followedList === "no_scope" ? [] : followedList },
      { weight: 0.5, items: recentRaw === "no_scope" ? [] : trackArtists(recentRaw) },
    ],
    SYNC_ARTIST_CAP,
  );
  const seen = new Set<string>();
  const tracks = [...ok(tShort), ...ok(tMedium), ...recentTracks]
    .filter((t) => !seen.has(t.id) && Boolean(seen.add(t.id)))
    .slice(0, SYNC_TRACK_CAP);
  return {
    artists,
    tracks,
    detail: {
      shortTerm: ok(short).length,
      mediumTerm: ok(medium).length,
      longTerm: ok(long).length,
      followed: followedList === "no_scope" ? "no_scope" : followedList.length,
      recentlyPlayed: recentRaw === "no_scope" ? "no_scope" : recentTracks.length,
    },
  };
}

/**
 * The response of this user's most recent SUCCESSFUL call of `slug`, from Composio's own
 * tool-execution logs (kept by Composio for up to a year; we store nothing). Used when a
 * shared managed-app quota (YouTube) blocks a live call. Only the caller's own user_id.
 */
async function lastSuccessfulFromLogs(userId: string, slug: string): Promise<unknown | null> {
  const list = await composio<{ logs?: { id: string; status?: string }[] }>("/logs/tool_execution", {
    body: {
      limit: 20,
      filters: [
        { field: "tool_slug", operator: "==", value: slug },
        { field: "user_id", operator: "==", value: userId },
        { field: "status", operator: "==", value: "success" },
      ],
      time_range: { from: Date.now() - 30 * 86_400_000, to: Date.now() },
    },
  });
  const hit = (list.logs ?? []).find((l) => l.status === "success") ?? list.logs?.[0];
  if (!hit) return null;
  const detail = await composio<{ data?: { response?: { body?: { data?: unknown } } } }>(
    `/logs/tool_execution/${encodeURIComponent(hit.id)}`,
  );
  return detail.data?.response?.body?.data ?? null;
}

function parseChannels(data: unknown): SyncedChannel[] {
  const out: SyncedChannel[] = [];
  for (const raw of findItems(data)) {
    const s = (raw as { snippet?: { title?: unknown; resourceId?: { channelId?: unknown } } }).snippet;
    const id = str(s?.resourceId?.channelId);
    const name = str(s?.title);
    if (id && name) out.push({ id, name });
  }
  return out;
}

/**
 * YouTube subscriptions, paged 50 at a time up to `max` (1 quota unit per page). If the
 * shared quota blocks page 1, falls back to this user's last good result in Composio's logs
 * (only works for someone who synced before); a later page failing keeps what we have.
 */
export async function fetchYoutubeSubscriptions(
  userId: string,
  max = SYNC_CHANNEL_CAP,
): Promise<{ channels: SyncedChannel[]; detail: SyncFetchDetail }> {
  const channels: SyncedChannel[] = [];
  let pageToken: string | undefined;
  let pages = 0;
  do {
    let data: unknown;
    try {
      data = await executeTool("youtube", "YOUTUBE_LIST_USER_SUBSCRIPTIONS", userId, {
        part: "snippet",
        maxResults: Math.min(50, max - channels.length),
        ...(pageToken ? { pageToken } : {}),
      });
    } catch (e) {
      if (pages > 0) break; // keep the pages we already have
      if (!(e instanceof HttpError && e.code === "youtube_quota")) throw e;
      const logged = await lastSuccessfulFromLogs(userId, "YOUTUBE_LIST_USER_SUBSCRIPTIONS").catch(() => null);
      if (!logged) throw e;
      return { channels: parseChannels(logged).slice(0, max), detail: { pages: 0, fromLogs: true } };
    }
    pages++;
    channels.push(...parseChannels(data));
    pageToken = findValue(data, ["nextPageToken"], () => true);
  } while (pageToken && channels.length < max && pages < 4);
  const seen = new Set<string>();
  const unique = channels.filter((c) => !seen.has(c.id) && Boolean(seen.add(c.id)));
  return { channels: unique.slice(0, max), detail: { pages } };
}

/** One page of 30 (the server-built demo profile depends on this exact list). */
export async function fetchYoutubeChannels(userId: string): Promise<SyncedChannel[]> {
  return (await fetchYoutubeSubscriptions(userId, SYNC_ITEM_CAP)).channels;
}

// ---------------------------------------------------------------- google (calendar)

/** ACTIVE connection for this user on a Google toolkit? (Placeholder mode: never.) */
export async function googleConnected(userId: string, product: "google" | "gmail" = "google"): Promise<boolean> {
  return (await googleDetail(userId, product)).state === "active";
}

/** Connection state on a Google toolkit (fresh from Composio, so it's safe to poll). */
export async function googleDetail(userId: string, product: "google" | "gmail" = "google"): Promise<ConnectionDetail> {
  if (!composioConfigured(product)) return { state: "none" };
  const accounts = await accountsFor(userId, [product]);
  remember(userId, product, accounts);
  return detailOf(accounts, product);
}

/** Tool output shapes aren't documented: unwrap JSON strings and common wrappers. */
function unwrap(data: unknown, depth = 0): unknown {
  if (typeof data === "string") {
    try {
      return unwrap(JSON.parse(data), depth + 1);
    } catch {
      return data;
    }
  }
  if (data && typeof data === "object" && depth < 4) {
    const obj = data as Record<string, unknown>;
    for (const key of ["response_data", "data", "body", "result"]) {
      if (obj[key] !== undefined && Object.keys(obj).length <= 3) return unwrap(obj[key], depth + 1);
    }
  }
  return data;
}

/** Depth-first search for the first value under any of `keys` that passes `ok`. */
function findValue(data: unknown, keys: string[], ok: (v: string) => boolean, depth = 0): string | undefined {
  if (!data || typeof data !== "object" || depth > 4) return undefined;
  const obj = data as Record<string, unknown>;
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "string" && ok(v)) return v;
  }
  for (const v of Object.values(obj)) {
    const found = findValue(v, keys, ok, depth + 1);
    if (found) return found;
  }
  return undefined;
}

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export interface GoogleIdentity {
  email: string;
  name: string | null;
}

/**
 * Signup identity. GOOGLECALENDAR_GET_CURRENT_USER still executes but was dropped from
 * Composio's tool list (Dec 2026), so fall back to the primary calendar, whose id is the
 * account's email. Google's calendar API has no display name (display_name is the email),
 * so `name` is usually null and the app asks for a first name.
 */
export async function getGoogleIdentity(userId: string): Promise<GoogleIdentity> {
  const read = (data: unknown): GoogleIdentity | null => {
    const d = unwrap(data);
    const email = findValue(d, ["email", "emailAddress", "account_id", "id", "calendarId", "primary_calendar_id", "primaryCalendarId"], isEmail);
    if (!email) return null;
    const name = findValue(d, ["displayName", "display_name", "name"], (v) => !isEmail(v) && v.length <= 80);
    return { email: email.toLowerCase(), name: name ?? null };
  };
  try {
    const hit = read(await executeTool("google", "GOOGLECALENDAR_GET_CURRENT_USER", userId, {}));
    if (hit) return hit;
  } catch (e) {
    if (e instanceof HttpError && e.status === 401) throw e; // token problem: the fallback would fail too
  }
  const hit = read(await executeTool("google", "GOOGLECALENDAR_GET_CALENDAR", userId, { calendar_id: "primary" }));
  if (!hit) throw new HttpError(502, "google_no_email");
  return hit;
}

export interface CalendarContact {
  email: string;
  meetings: number;
  upcoming: number;
}

/**
 * People you've shared calendar events with: last 60 days + next 30. Only attendee
 * emails and counts leave this function; titles, times and descriptions are dropped.
 */
export async function fetchCalendarContacts(userId: string, selfEmail?: string): Promise<CalendarContact[]> {
  const now = Date.now();
  const day = 86_400_000;
  const data = unwrap(
    await executeTool("google", "GOOGLECALENDAR_EVENTS_LIST", userId, {
      calendarId: "primary",
      timeMin: new Date(now - 60 * day).toISOString(),
      timeMax: new Date(now + 30 * day).toISOString(),
      singleEvents: true,
      orderBy: "startTime",
      maxResults: 250,
      maxAttendees: 50,
    }),
  );
  const contacts = new Map<string, CalendarContact>();
  for (const raw of findItems(data).length ? findItems(data) : Array.isArray(data) ? data : []) {
    const ev = raw as { attendees?: unknown; start?: { dateTime?: unknown; date?: unknown } };
    if (!Array.isArray(ev.attendees) || ev.attendees.length > 50) continue; // skip all-hands
    const start = Date.parse(str(ev.start?.dateTime) ?? str(ev.start?.date) ?? "");
    const upcoming = Number.isFinite(start) && start > now;
    for (const a of ev.attendees as { email?: unknown; self?: unknown; resource?: unknown }[]) {
      const email = str(a.email)?.toLowerCase();
      if (!email || a.self === true || a.resource === true || email === selfEmail || !isEmail(email)) continue;
      const c = contacts.get(email) ?? { email, meetings: 0, upcoming: 0 };
      if (upcoming) c.upcoming += 1;
      else c.meetings += 1;
      contacts.set(email, c);
    }
  }
  return [...contacts.values()];
}

/**
 * Placeholder calendar: emails of seed users (see scripts/seed.ts), so the "people
 * you've met" step demos without Composio keys.
 */
export const FIXTURE_CALENDAR: CalendarContact[] = [
  { email: "emma.wilson@example.com", meetings: 4, upcoming: 1 },
  { email: "daniel.chen@example.com", meetings: 2, upcoming: 0 },
  { email: "jessica.lee@example.com", meetings: 1, upcoming: 1 },
  { email: "mike.davis@example.com", meetings: 3, upcoming: 0 },
  { email: "someone.not.on.vibe-rater@example.com", meetings: 5, upcoming: 2 },
];


// ---------------------------------------------------------------- gmail (metadata only)

/** Pulls every email address out of header-ish strings like `"Ana" <ana@x.com>, bo@y.com`. */
function emailsIn(value: unknown): string[] {
  if (typeof value !== "string") return [];
  return [...value.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map((m) => m[0].toLowerCase());
}

/** Header value from either flat fields (to/cc/sender) or payload.headers [{name, value}]. */
function header(msg: Record<string, unknown>, ...names: string[]): string[] {
  const out: string[] = [];
  for (const n of names) {
    for (const key of [n, n.toLowerCase(), n[0].toUpperCase() + n.slice(1)]) {
      const v = msg[key];
      if (typeof v === "string") out.push(v);
      if (Array.isArray(v)) out.push(...v.filter((x): x is string => typeof x === "string"));
    }
  }
  const headers = (msg.payload as { headers?: { name?: string; value?: string }[] } | undefined)?.headers;
  if (Array.isArray(headers)) {
    for (const h of headers) if (h.name && names.some((n) => n.toLowerCase() === h.name!.toLowerCase()) && h.value) out.push(h.value);
  }
  return out;
}

/** Message list from GMAIL_FETCH_EMAILS (wrapping undocumented: look for messages/items). */
function messagesIn(data: unknown): Record<string, unknown>[] {
  const d = unwrap(data) as Record<string, unknown> | unknown[];
  if (Array.isArray(d)) return d as Record<string, unknown>[];
  for (const key of ["messages", "items", "emails"]) {
    const v = (d as Record<string, unknown>)?.[key];
    if (Array.isArray(v)) return v as Record<string, unknown>[];
  }
  return findItems(d) as Record<string, unknown>[];
}

async function fetchEmailMeta(userId: string, query: string, max: number): Promise<Record<string, unknown>[]> {
  const data = await executeTool("gmail", "GMAIL_FETCH_EMAILS", userId, {
    query,
    max_results: max,
    include_payload: false, // no bodies
    verbose: false,
  });
  return messagesIn(data);
}

export interface EmailContact {
  email: string;
  emails: number;
}

/**
 * People you EMAIL (recipients of your sent mail, last 90 days). Only addresses and
 * counts leave this function: no subjects, bodies or dates.
 */
export async function fetchEmailContacts(userId: string, selfEmail?: string): Promise<EmailContact[]> {
  const msgs = await fetchEmailMeta(userId, "in:sent newer_than:90d", 100);
  const counts = new Map<string, number>();
  for (const m of msgs) {
    const recipients = new Set(header(m, "to", "cc").flatMap(emailsIn));
    for (const e of recipients) {
      if (e === selfEmail || /no-?reply|notifications?@|mailer-daemon/.test(e)) continue;
      counts.set(e, (counts.get(e) ?? 0) + 1);
    }
  }
  return [...counts].map(([email, emails]) => ({ email, emails }));
}

/** Senders we read (counts only) for "vibe receipts". Domain substring -> label. */
export const RECEIPT_SENDERS: { match: string; label: string }[] = [
  { match: "strava.com", label: "Strava" },
  { match: "beliapp", label: "Beli" },
  { match: "beli.app", label: "Beli" },
  { match: "ticketmaster", label: "Ticketmaster" },
  { match: "livenation", label: "Live Nation" },
  { match: "dice.fm", label: "DICE" },
  { match: "ra.co", label: "Resident Advisor" },
  { match: "residentadvisor", label: "Resident Advisor" },
  { match: "eventbrite", label: "Eventbrite" },
  { match: "classpass", label: "ClassPass" },
  { match: "opentable", label: "OpenTable" },
  { match: "resy.com", label: "Resy" },
  { match: "goodreads", label: "Goodreads" },
  { match: "letterboxd", label: "Letterboxd" },
  { match: "alltrails", label: "AllTrails" },
];

export interface ReceiptSource {
  label: string;
  count: number;
}

/** Counts mail from the allowlisted senders over the last year. Sender only, nothing else. */
export async function fetchVibeReceipts(userId: string): Promise<ReceiptSource[]> {
  const domains = [...new Set(RECEIPT_SENDERS.map((r) => r.match.includes(".") ? r.match : `${r.match}.com`))];
  const msgs = await fetchEmailMeta(userId, `newer_than:365d from:(${domains.join(" OR ")})`, 200);
  const counts = new Map<string, number>();
  for (const m of msgs) {
    const from = header(m, "from", "sender").flatMap(emailsIn)[0];
    if (!from) continue;
    const hit = RECEIPT_SENDERS.find((r) => from.split("@")[1]?.includes(r.match));
    if (hit) counts.set(hit.label, (counts.get(hit.label) ?? 0) + 1);
  }
  return [...counts].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
}

export const FIXTURE_RECEIPTS: ReceiptSource[] = [
  { label: "Resident Advisor", count: 7 },
  { label: "Strava", count: 23 },
  { label: "Beli", count: 5 },
];

// ---------------------------------------------------------------- placeholder fixtures

/**
 * Realistic Toronto taste for placeholder mode. Artists are hashed by name on the
 * phone, so Kaytranada / Jamie xx / Fred again.. / Channel Tres / Tems / Burna Boy /
 * PARTYNEXTDOOR overlap with seed profiles and a demo sync lands real "You both love X"
 * matches. Channels hash by channel id, so they only add interests, not shared hashes.
 */
export const FIXTURE_ARTISTS: SyncedArtist[] = [
  { id: "fixture-kaytranada", name: "Kaytranada", genres: ["canadian electronic", "house", "alternative r&b"] },
  { id: "fixture-jamie-xx", name: "Jamie xx", genres: ["uk dance", "electronic"] },
  { id: "fixture-fred-again", name: "Fred again..", genres: ["house", "uk dance"] },
  { id: "fixture-tems", name: "Tems", genres: ["afro r&b", "nigerian pop"] },
  { id: "fixture-daniel-caesar", name: "Daniel Caesar", genres: ["canadian contemporary r&b", "neo soul"] },
  { id: "fixture-channel-tres", name: "Channel Tres", genres: ["house", "deep house"] },
  { id: "fixture-badbadnotgood", name: "BADBADNOTGOOD", genres: ["jazz", "canadian hip hop"] },
  { id: "fixture-charlotte-day-wilson", name: "Charlotte Day Wilson", genres: ["canadian contemporary r&b"] },
  { id: "fixture-partynextdoor", name: "PARTYNEXTDOOR", genres: ["canadian hip hop", "r&b"] },
  { id: "fixture-burna-boy", name: "Burna Boy", genres: ["afrobeats", "nigerian pop"] },
  { id: "fixture-little-simz", name: "Little Simz", genres: ["uk hip hop"] },
  { id: "fixture-mustafa", name: "Mustafa", genres: [] },
];

export const FIXTURE_TRACKS: SyncedTrack[] = [
  { id: "fixture-t-10", name: "10%", artists: ["Kaytranada", "Kali Uchis"], album: "BUBBA" },
  { id: "fixture-t-gosh", name: "Gosh", artists: ["Jamie xx"], album: "In Colour" },
  { id: "fixture-t-free-mind", name: "Free Mind", artists: ["Tems"], album: "For Broken Ears" },
  { id: "fixture-t-get-you", name: "Get You", artists: ["Daniel Caesar", "Kali Uchis"], album: "Freudian" },
  { id: "fixture-t-delilah", name: "Delilah (pull me out of this)", artists: ["Fred again..", "Delilah Montagu"], album: "Actual Life 3" },
  { id: "fixture-t-6-man", name: "6 Man", artists: ["Drake"], album: "If You're Reading This It's Too Late" },
  { id: "fixture-t-last-last", name: "Last Last", artists: ["Burna Boy"], album: "Love, Damini" },
  { id: "fixture-t-time-moves-slow", name: "Time Moves Slow", artists: ["BADBADNOTGOOD", "Samuel T. Herring"], album: "IV" },
];

export const FIXTURE_CHANNELS: SyncedChannel[] = [
  { id: "UCsBjURrPoezykLs9EqgamOA", name: "Fireship" },
  { id: "UCBJycsmduvYEL83R_U4JriQ", name: "Marques Brownlee" },
  { id: "UCHnyfMqiRRG1u-2MsSQLbXA", name: "Veritasium" },
  { id: "UCsXVk37bltHxD1rDPwtNM8Q", name: "Kurzgesagt – In a Nutshell" },
  { id: "UCfm4y4rHF5HGrSr-qbvOwOg", name: "Lilly Singh" },
  { id: "fixture-theo", name: "Theo - t3.gg" },
  { id: "fixture-dezeen", name: "Dezeen" },
  { id: "fixture-joshua-weissman", name: "Joshua Weissman" },
  { id: "fixture-nardwuar", name: "Nardwuar the Human Serviette" },
  { id: "fixture-jeff-nippard", name: "Jeff Nippard" },
];
