import Constants from "expo-constants";
import type {
  InterestPick,
  SecondDegreeMatch,
  ConnectionDetail,
  SyncConnectResponse,
  SyncFetchResponse,
  SyncProvider,
  SyncStatusResponse,
} from "@viberater/shared";
import { getSession } from "./session";

/** EXPO_PUBLIC_API_URL, else the Mac running `expo start` on port 3000 (same Wi-Fi). */
export const API_URL: string = (() => {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env) return env.replace(/\/$/, "");
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  return `http://${host ?? "localhost"}:3000`;
})();

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

/** The public tunnel (EXPO_PUBLIC_FALLBACK_API_URL): used once the cable/LAN address stops answering. */
const FALLBACK_URL: string | null = process.env.EXPO_PUBLIC_FALLBACK_API_URL?.replace(/\/$/, "") || null;
let base = API_URL;

/** Where API requests (and relative photo URLs) go right now. */
export function apiBase(): string {
  return base;
}

/**
 * fetch() against the API. If the server can't be reached at all (the cable reconnected and
 * the Mac got a new address), retry once through the public tunnel and stay on it.
 */
// The cable/LAN address is fast; the tunnel is the backup. Check the cable at launch (mDNS
// names like chin2.local can take a few seconds to resolve the first time, so be patient),
// and while on the tunnel keep re-checking the cable and switch back as soon as it answers.
async function cableAlive(ms: number): Promise<boolean> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    await fetch(`${API_URL}/api/events`, { signal: c.signal });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}
if (FALLBACK_URL && API_URL !== FALLBACK_URL) {
  void cableAlive(8000).then((ok) => {
    if (!ok) base = FALLBACK_URL;
  });
  setInterval(() => {
    if (base !== FALLBACK_URL) return;
    void cableAlive(3000).then((ok) => {
      if (ok) base = API_URL;
    });
  }, 20_000);
}

export async function apiFetch(path: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const attempt = async (root: string, ms = timeoutMs) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      return await fetch(root + path, { ...init, signal: controller.signal });
    } catch {
      throw new ApiError(0, controller.signal.aborted ? "timeout" : "network");
    } finally {
      clearTimeout(timer);
    }
  };
  try {
    // Reads give up on an unreachable cable address sooner; writes keep their full timeout.
    const isRead = !init.method || init.method === "GET";
    const first = isRead && FALLBACK_URL && base !== FALLBACK_URL ? Math.min(timeoutMs, 6000) : timeoutMs;
    return await attempt(base, first);
  } catch (err) {
    if (!FALLBACK_URL || base === FALLBACK_URL) throw err;
    const res = await attempt(FALLBACK_URL);
    base = FALLBACK_URL; // it answered: use the tunnel for the rest of this session
    return res;
  }
}


async function call<T>(
  path: string,
  init: { body?: unknown; method?: string; timeoutMs?: number } = {},
): Promise<T> {
  const session = getSession();
  const res = await apiFetch(
    path,
    {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: {
        "content-type": "application/json",
        ...(session ? { "x-vr-secret": session.secret } : {}),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
    },
    init.timeoutMs ?? 15_000,
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (json as { error?: string }).error ?? "error");
  return json as T;
}

export interface Receipt {
  vibe: number[] | null;
  tags: string[];
  entityHashes: number;
  confidence: number;
  /** Synced Spotify/YouTube items stored on the server. */
  synced?: { artists: number; tracks: number; channels: number };
  rawDataStored: boolean;
}

export interface Friend {
  id: string;
  name: string;
  username: string;
  source: string;
  /** Vibe score with this friend; null until both have a vibe. */
  score?: number | null;
  sharedIdx?: number[];
  sharedInterests?: string[];
  /** Signed photo URL (relative to the API); null when they have no photo. */
  avatarUrl?: string | null;
  /** Our 20-second bump photo together (relative URL), and the event it was taken at. */
  photoUrl?: string | null;
  photoPlace?: string | null;
}

export interface Partner {
  id: string;
  name: string;
  username: string;
  avatarUrl?: string | null;
}

export interface CalendarPerson {
  userId: string;
  name: string;
  meetings: number;
  upcoming: number;
  /** Times you emailed them (Gmail, if connected). */
  emails?: number;
  token: string;
}

export interface ReceiptSource {
  label: string;
  count: number;
}

export interface GoogleCompleteResponse {
  /** "pending" while Composio hasn't marked the connection ACTIVE yet: poll again. */
  status: "ok" | "pending";
  userId: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  /** True when this Google account already had a Vibe-Rater account (signed back in). */
  existing: boolean;
  onboarded: boolean;
  hasProfile: boolean;
}

export interface BumpPerk {
  title: string;
  url: string | null;
  creator: string;
  event: string;
}

export interface MyPod {
  podId: string;
  round: number;
  event: string;
  color: { key: string; name: string; hex: string; emoji: string };
  topic: string | null;
  members: { id: string; name: string; avatarUrl: string | null }[];
  startedAt: string;
}

export interface CreatorEvent {
  id: string;
  title: string;
  place: string | null;
  startsAt: string;
  endsAt: string;
  pinned: boolean;
  here: number;
  going: number;
  perkTitle: string | null;
  perkUrl: string | null;
  photos: number;
  perkClaims: number;
  podRound: number | null;
  /** Set when I'm co-hosting someone else's event: the owner's name. */
  hostName?: string | null;
  /** A pod round is live right now ("End pod time" closes it). */
  podActive?: boolean;
}

/** Someone in my crew / at my event (creator drill-downs). */
export interface CrewPerson {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  tags: string[];
  /** Checked in right now. */
  here: boolean;
}

export interface EventPeople {
  here: CrewPerson[];
  going: CrewPerson[];
  claims: CrewPerson[];
  photos: { url: string; names: [string, string]; at: string }[];
}

export interface AudienceDNA {
  fans: number;
  top: { slug: string; label: string; fans: number; share: number }[];
  overlaps: { label: string; lift: number; share: number }[];
  ideas: { name: string; format: string; price: string; why: string }[];
}

export interface RadarPerson {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  /** Already a 1st-degree connection. */
  friend: boolean;
  score: number;
  sharedIdx: number[];
  sharedInterests: string[];
}

export interface VibeEvent {
  id: string;
  title: string;
  place: string | null;
  creatorName: string;
  startsAt: string;
  endsAt: string;
  here: number;
  /** Member perk ("20% off at the event"), unlocked on check-in; shown again at the bump photo. */
  perk?: string | null;
  /** My ticket number (Stan leads get one saved), or null. */
  ticket?: number | null;
  /** People with a ticket or checked in. */
  going?: number;
  /** Check-in only works near the place. */
  pinned: boolean;
  checkedIn: boolean;
  /** Who else is here (only once I've checked in), strongest vibe first. */
  people: RadarPerson[];
}

export const api = {
  join: (body: { name: string; phone: string; ig?: string; discoverable: boolean; creator?: string }) =>
    call<{ userId: string; username: string; secret: string; isNew: boolean }>("/api/join", { body }),
  // Google-first signup: start -> googleLink (Composio) -> googleComplete -> updateMe(phone)
  authStart: () => call<{ userId: string; username: string; secret: string }>("/api/auth/start", { method: "POST" }),
  googleLink: (callbackUrl: string, product: "calendar" | "gmail" = "calendar") =>
    call<{ redirectUrl: string | null; placeholder: boolean; alreadyConnected: boolean }>("/api/auth/google/link", {
      body: { callbackUrl, product },
    }),
  googleStatus: () =>
    call<{
      placeholder: boolean;
      connected: { calendar: boolean; gmail: boolean };
      detail?: { calendar: ConnectionDetail; gmail: ConnectionDetail };
    }>("/api/auth/google/status"),
  // Vibe receipts from allowlisted senders in Gmail (labels + counts only).
  gmailReceipts: () =>
    call<{ connected: boolean; placeholder: boolean; sources: ReceiptSource[]; picks: InterestPick[] }>("/api/gmail/receipts", {
      timeoutMs: 25_000,
    }),
  googleComplete: () => call<GoogleCompleteResponse>("/api/auth/google/complete", { method: "POST", timeoutMs: 25_000 }),
  updateMe: (body: { name?: string; phone?: string; ig?: string; discoverable?: boolean; isCreator?: boolean }) =>
    call<{ ok: true; onboarded: boolean; username?: string }>("/api/me", { body, method: "PATCH" }),
  // "People you've met": calendar co-attendees who use Vibe-Rater (nothing stored until accepted).
  calendarSuggestions: () =>
    call<{ connected: boolean; placeholder: boolean; scanned: number; people: CalendarPerson[] }>("/api/calendar/suggestions", {
      timeoutMs: 25_000,
    }),
  calendarAccept: (people: { userId: string; token: string }[]) =>
    call<{ added: number }>("/api/calendar/accept", { body: { people } }),
  profile: (body: { picks: InterestPick[]; entityHashes: string[] }) =>
    call<{ receipt: Receipt }>("/api/profile", { body }),
  me: () =>
    call<{
      id: string;
      username: string;
      name: string;
      ig: string | null;
      discoverable: boolean;
      isCreator?: boolean;
      hasPhone: boolean;
      simulateExtras?: boolean;
      /** Demo accounts only: names of the server-built items, in upload order. */
      demoItemNames?: string[];
      avatarUrl: string | null;
      receipt: Receipt;
    }>(
      "/api/me",
    ),
  bump: (body: { g: number; lat?: number; lng?: number; scope?: string }) =>
    call<{ paired: boolean; partner?: Partner }>("/api/bump", {
      body,
      timeoutMs: 8_000,
    }),
  // Disconnect from someone: removes our connection and our bump photo.
  disconnect: (userId: string) => call<{ ok: true }>(`/api/connect/${userId}`, { method: "DELETE" }),
  connect: (username: string) =>
    call<{ paired: boolean; partner: Partner }>("/api/connect", {
      body: { username },
    }),
  // Profile photo: a 512px JPEG + an 8px "tiny" (all blurred cards ever get), both base64.
  setAvatar: (body: { jpeg: string; tiny: string }) =>
    call<{ ok: true; avatarUrl: string }>("/api/me/avatar", { body, timeoutMs: 30_000 }),
  removeAvatar: () => call<{ ok: true; avatarUrl: null }>("/api/me/avatar", { method: "DELETE" }),
  // The optional 20-second bump photo (base64 JPEG).
  bumpPhoto: (partnerId: string, jpeg: string) =>
    call<{ ok: true; photoUrl: string | null; perk: BumpPerk | null }>("/api/bump/photo", {
      body: { partnerId, jpeg },
      timeoutMs: 30_000,
    }),
  // Find My Vibe-Rater: live location, shared only at the same live event.
  findPing: (at: { lat: number; lng: number; accuracy?: number | null }) =>
    call<{ ok: true }>("/api/find/ping", { body: at, timeoutMs: 8_000 }),
  locate: (userId: string) =>
    call<{ event: string; location: { lat: number; lng: number; accuracy: number | null; ageS: number } | null }>(
      `/api/find/${userId}`,
      { timeoutMs: 8_000 },
    ),
  flash: (userId: string) => call<{ ok: true; seconds: number }>(`/api/find/${userId}/beacon`, { method: "POST" }),
  beacons: () => call<{ beacons: { id: string; name: string; leftS: number }[] }>("/api/find/beacons", { timeoutMs: 8_000 }),
  ackBeacon: (fromId: string) => call<{ ok: true }>(`/api/find/beacons?from=${fromId}`, { method: "DELETE" }),
  // UWB mode (Nearby Interaction): swap discovery tokens with one person at the same event.
  uwbPost: (userId: string, token: string) =>
    call<{ ok: true; peer: { token: string; ageS: number } | null }>(`/api/find/${userId}/uwb`, { body: { token }, timeoutMs: 8_000 }),
  uwbGet: (userId: string) => call<{ peer: { token: string; ageS: number } | null }>(`/api/find/${userId}/uwb`, { timeoutMs: 8_000 }),
  /** Who's trying to find me with UWB right now (the app answers automatically). */
  uwbIncoming: () =>
    call<{ finders: { id: string; name: string; token: string; ageS: number }[] }>("/api/find/uwb/incoming", { timeoutMs: 8_000 }),
  uwbDelete: (userId: string) => call<{ ok: true }>(`/api/find/${userId}/uwb`, { method: "DELETE", timeoutMs: 5_000 }),
  pods: () => call<{ pod: MyPod | null }>("/api/pods", { timeoutMs: 8_000 }),
  // Creator mode (your own account as a creator).
  creator: () => call<{ fans: number; events: CreatorEvent[] }>("/api/creator"),
  creatorFans: () => call<{ fans: CrewPerson[] }>("/api/creator/fans", { timeoutMs: 15_000 }),
  creatorEventPeople: (id: string) => call<EventPeople>(`/api/creator/events/${id}`, { timeoutMs: 15_000 }),
  creatorDna: () => call<{ dna: AudienceDNA | null }>("/api/creator/dna", { timeoutMs: 30_000 }),
  creatorDrop: (body: { title: string; place?: string; startInMin?: number; hours?: number; pinToStanHQ?: boolean; perkTitle?: string; perkUrl?: string }) =>
    call<{ ok: true; id: string; fans: number; texted: number }>("/api/creator/events", { body, timeoutMs: 30_000 }),
  creatorAction: (id: string, body: { action: "pods" | "endpods" | "crowd" | "end" | "perk"; perkTitle?: string; perkUrl?: string }) =>
    call<{ ok: true; pods?: number; people?: number; round?: number; added?: number }>(`/api/creator/events/${id}`, { body, timeoutMs: 30_000 }),
  events: () => call<{ events: VibeEvent[] }>("/api/events"),
  checkIn: (id: string, at?: { lat: number; lng: number }) =>
    call<{ ok: true; people: RadarPerson[] }>(`/api/events/${id}/checkin`, { body: at ?? {}, timeoutMs: 25_000 }),
  graph: () => call<{ vibePending: boolean; friends: Friend[]; matches: SecondDegreeMatch[] }>("/api/graph"),
  intro: (body: { targetId: string; opener?: string }) =>
    call<{ introId: string; code: number; state: string }>("/api/intro", { body }),
  llmInterests: (body: { artists: { name: string; genres?: string[] }[]; channels: { name: string }[] }) =>
    call<{ picks: InterestPick[]; source: string }>("/api/llm/interests", { body, timeoutMs: 25_000 }),
  llmOpener: (body: { requesterName: string; bridgeName: string; shared: string[] }) =>
    call<{ opener: string; source: string }>("/api/llm/opener", { body, timeoutMs: 20_000 }),
  // Spotify/YouTube via Composio. The server only proxies: nothing fetched is stored there.
  syncConnect: (provider: SyncProvider, callbackUrl?: string, reconnect?: boolean) =>
    call<SyncConnectResponse>("/api/sync/connect", { body: { provider, callbackUrl, ...(reconnect ? { reconnect } : {}) } }),
  syncStatus: () => call<SyncStatusResponse>("/api/sync/status"),
  syncFetch: (provider: SyncProvider) =>
    call<SyncFetchResponse>("/api/sync/fetch", { body: { provider }, timeoutMs: 25_000 }),
};
