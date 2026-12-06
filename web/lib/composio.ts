// Composio pass-through for Spotify + YouTube + Google Calendar (REST v3.1, plain fetch, no SDK).
// Google Calendar doubles as "Continue with Google": GOOGLECALENDAR_GET_CURRENT_USER gives
// the signup identity (Composio is not an identity provider itself).
//
// PRIVACY RULES for this file: nothing fetched here is stored, cached or logged.
// Errors are thrown as HttpError codes only, never with response bodies (they can
// contain listening data or tokens).
//
// Placeholder mode: a provider with no COMPOSIO_API_KEY or no auth config id
// "connects" instantly and serves the Toronto fixtures below, so demos never break.
import { SYNC_ITEM_CAP, type SyncedArtist, type SyncedChannel, type SyncedTrack, type SyncProvider } from "@viberater/shared";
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
}

/** Which providers have an ACTIVE connected account for this user. */
export async function connectionStatus(userId: string): Promise<Record<SyncProvider, boolean>> {
  const out: Record<SyncProvider, boolean> = { spotify: false, youtube: false };
  const live = SYNC_PROVIDERS.filter(composioConfigured);
  for (const p of SYNC_PROVIDERS) if (!composioConfigured(p)) out[p] = true; // placeholder
  if (live.length === 0) return out;

  const q = new URLSearchParams();
  q.append("user_ids", userId);
  q.append("statuses", "ACTIVE");
  for (const p of live) q.append("auth_config_ids", authConfigId(p)!);
  const { items } = await composio<{ items: ConnectedAccount[] }>(`/connected_accounts?${q}`);

  for (const p of live) {
    out[p] = items.some(
      (a) =>
        a.status === "ACTIVE" &&
        !a.is_disabled &&
        (a.auth_config?.id === authConfigId(p) || a.toolkit?.slug === PROVIDERS[p].toolkit),
    );
  }
  return out;
}

/**
 * Hosted Connect Link for this user. `callbackUrl` must be https (or http in local
 * dev): custom schemes like exp:// are not documented as accepted, so the app's deep
 * link goes through /api/sync/callback, which 302s back into the app.
 */
export async function createConnectLink(userId: string, provider: Toolkit, callbackUrl?: string): Promise<string> {
  const res = await composio<{ redirect_url?: string }>("/connected_accounts/link", {
    body: { auth_config_id: authConfigId(provider), user_id: userId, ...(callbackUrl ? { callback_url: callbackUrl } : {}) },
  });
  if (!res.redirect_url) throw new HttpError(502, "composio_no_link");
  return res.redirect_url;
}

// ---------------------------------------------------------------- tools

async function executeTool(provider: Toolkit, slug: string, userId: string, args: Record<string, unknown>): Promise<unknown> {
  // v3.1 runs `latest` when no version is sent. Pin with COMPOSIO_TOOLKIT_VERSION_* if
  // a toolkit update ever changes the output shape mid-demo.
  const version = process.env[PROVIDERS[provider].versionEnv] || undefined;
  const res = await composio<{ data?: unknown; successful?: boolean; error?: unknown }>(`/tools/execute/${slug}`, {
    body: { user_id: userId, arguments: args, ...(version ? { version } : {}) },
  });
  if (!res.successful) {
    // `error` text is never logged or returned; only classified. Composio's managed apps
    // share provider quotas (YouTube especially), so surface that case distinctly.
    const text = typeof res.error === "string" ? res.error : JSON.stringify(res.error ?? "");
    if (/quota|rateLimitExceeded|userRateLimit|429/i.test(text)) throw new HttpError(429, `${provider}_quota`);
    throw new HttpError(502, "composio_tool_failed");
  }
  return res.data;
}

/** Composio's `data` wrapping isn't documented per tool: find the first `items` array. */
function findItems(data: unknown, depth = 0): unknown[] {
  if (!data || typeof data !== "object" || depth > 3) return [];
  const obj = data as Record<string, unknown>;
  if (Array.isArray(obj.items)) return obj.items;
  for (const key of ["response_data", "data", "body", "result"]) {
    const found = findItems(obj[key], depth + 1);
    if (found.length) return found;
  }
  return [];
}

const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v : undefined);

export async function fetchSpotifyArtists(userId: string): Promise<SyncedArtist[]> {
  const data = await executeTool("spotify", "SPOTIFY_GET_USER_S_TOP_ARTISTS", userId, {
    time_range: "medium_term",
    limit: SYNC_ITEM_CAP,
  });
  const out: SyncedArtist[] = [];
  for (const raw of findItems(data)) {
    const a = raw as { id?: unknown; name?: unknown; genres?: unknown };
    const id = str(a.id);
    const name = str(a.name);
    if (!id || !name) continue;
    // `genres` is deprecated by Spotify and often empty for Dev Mode apps; the model covers the gap.
    const genres = Array.isArray(a.genres) ? a.genres.filter((g): g is string => typeof g === "string").slice(0, 10) : [];
    out.push(genres.length ? { id, name, genres } : { id, name });
  }
  return out.slice(0, SYNC_ITEM_CAP);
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

export async function fetchSpotifyTracks(userId: string): Promise<SyncedTrack[]> {
  const data = await executeTool("spotify", "SPOTIFY_GET_USER_S_TOP_TRACKS", userId, {
    time_range: "medium_term",
    limit: SYNC_ITEM_CAP,
  });
  const out: SyncedTrack[] = [];
  for (const raw of findItems(data)) {
    const t = raw as { id?: unknown; name?: unknown; artists?: unknown; album?: { name?: unknown } };
    const id = str(t.id);
    const name = str(t.name);
    if (!id || !name) continue;
    const artists = Array.isArray(t.artists)
      ? t.artists.map((a) => str((a as { name?: unknown })?.name)).filter((n): n is string => Boolean(n))
      : [];
    const album = str(t.album?.name);
    out.push(album ? { id, name, artists, album } : { id, name, artists });
  }
  return out.slice(0, SYNC_ITEM_CAP);
}

export async function fetchYoutubeChannels(userId: string): Promise<SyncedChannel[]> {
  let data: unknown;
  try {
    data = await executeTool("youtube", "YOUTUBE_LIST_USER_SUBSCRIPTIONS", userId, {
      part: "snippet",
      maxResults: SYNC_ITEM_CAP,
    });
  } catch (e) {
    // Composio's managed YouTube app shares one Google quota across all its customers.
    // Fall back to this user's last good result from Composio's own execution logs.
    if (!(e instanceof HttpError && e.code === "youtube_quota")) throw e;
    data = await lastSuccessfulFromLogs(userId, "YOUTUBE_LIST_USER_SUBSCRIPTIONS").catch(() => null);
    if (!data) throw e;
  }
  const out: SyncedChannel[] = [];
  for (const raw of findItems(data)) {
    const s = (raw as { snippet?: { title?: unknown; resourceId?: { channelId?: unknown } } }).snippet;
    const id = str(s?.resourceId?.channelId);
    const name = str(s?.title);
    if (id && name) out.push({ id, name });
  }
  return out.slice(0, SYNC_ITEM_CAP);
}

// ---------------------------------------------------------------- google (calendar)

/** ACTIVE connection for this user on a Google toolkit? (Placeholder mode: never.) */
export async function googleConnected(userId: string, product: "google" | "gmail" = "google"): Promise<boolean> {
  if (!composioConfigured(product)) return false;
  const q = new URLSearchParams({ user_ids: userId, statuses: "ACTIVE", auth_config_ids: authConfigId(product)! });
  const { items } = await composio<{ items: ConnectedAccount[] }>(`/connected_accounts?${q}`);
  return items.some((a) => a.status === "ACTIVE" && !a.is_disabled);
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

/** Signup identity via GOOGLECALENDAR_GET_CURRENT_USER (email + display name, no photo). */
export async function getGoogleIdentity(userId: string): Promise<GoogleIdentity> {
  const data = unwrap(await executeTool("google", "GOOGLECALENDAR_GET_CURRENT_USER", userId, {}));
  const email = findValue(data, ["email", "emailAddress", "id", "calendarId", "primaryCalendarId"], isEmail);
  if (!email) throw new HttpError(502, "google_no_email");
  const name = findValue(data, ["displayName", "name", "display_name", "summary"], (v) => !isEmail(v) && v.length <= 80);
  return { email: email.toLowerCase(), name: name ?? null };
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
