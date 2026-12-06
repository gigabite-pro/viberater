// UWB mode for Find My Vibe-Rater (Apple Nearby Interaction, dev builds on iPhone 11+ only).
// Both phones post a discovery token addressed to each other through our server, then each
// runs a Nearby Interaction session with the other's token: ~10 cm distance plus a direction.
// In Expo Go, the simulator, or an older phone the native module is missing or unsupported
// and the Find screen stays on GPS.
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { NearbyInteraction, type NIUpdate } from "../../modules/nearby-interaction";
import { api, ApiError } from "./api";

/** How long to wait for their token before showing GPS (we keep listening after that). */
export const UWB_WAIT_MS = 10_000;
/** A UWB reading older than this doesn't drive the screen any more. */
const STALE_MS = 3_000;
const POLL_MS = 2_000;
const REPOST_MS = 30_000;

export type UwbPhase =
  /** No native module (Expo Go), simulator, or a phone without a U1/U2 chip. */
  | "unsupported"
  /** My token is posted; their phone hasn't posted one for me yet. */
  | "waiting"
  /** We have their token and the session is running, but no reading yet (or it went stale). */
  | "connecting"
  /** Fresh distance from the UWB chip. */
  | "ranging"
  /** The user turned Nearby Interaction off for the app, or the session failed for good. */
  | "denied"
  | "failed";

export interface UwbState {
  phase: UwbPhase;
  /** Waited UWB_WAIT_MS with no token from them: the screen shows GPS. */
  gaveUp: boolean;
  /** Metres. */
  distance: number | null;
  /** Degrees, 0 = straight out the back of the phone, + = right. null when the chip has no direction yet. */
  azimuthDeg: number | null;
  vertical: NIUpdate["vertical"] | null;
  cameraAssistance: boolean;
  /** Camera-assisted direction still converging: movement | horizontalSweep | verticalSweep | lighting */
  coach: string[];
  /** Debug: where the direction came from, and ARKit tracking. */
  dirSource: string | null;
  tracking: string | null;
  /** Camera permission (camera assistance = the arrow on iPhone 14+). */
  camAuth: string | null;
  /** Last native session error, for the status line. */
  lastError: string | null;
}

const INITIAL: UwbState = {
  phase: "unsupported",
  gaveUp: false,
  distance: null,
  azimuthDeg: null,
  vertical: null,
  cameraAssistance: false,
  coach: [],
  dirSource: null,
  tracking: null,
  camAuth: null,
  lastError: null,
};

/** Native helpers that older builds don't have: call them only if present. */
function camAuthNow(): string | null {
  const ni = NearbyInteraction as unknown as { cameraAuth?: () => string } | null;
  try {
    return ni?.cameraAuth ? ni.cameraAuth() : null;
  } catch {
    return null;
  }
}
function lastNativeError(): string | null {
  const ni = NearbyInteraction as unknown as { lastError?: () => string | null } | null;
  try {
    return ni?.lastError ? ni.lastError() : null;
  } catch {
    return null;
  }
}

/** On iPhone 14+ the arrow needs camera assistance: ask for the camera before starting,
 *  so iOS shows the prompt instead of Find silently running without direction. */
async function ensureCameraForDirection(): Promise<void> {
  const caps = uwbCapabilities();
  if (!caps || caps.direction || !caps.cameraAssistance) return;
  const ni = NearbyInteraction as unknown as { requestCamera?: () => Promise<boolean> } | null;
  if (camAuthNow() === "notDetermined" && ni?.requestCamera) await ni.requestCamera().catch(() => false);
}

// Tokens the other phone posted back to me as an ANSWER while I was finding them. After I
// close Find, my responder must not mistake those for "they're finding me", or the two
// phones answer each other forever (and the "X is finding you" pill never goes away).
// A real new search from them always comes with a fresh token (their session restarts).
const answerTokens = new Set<string>();
const answerKey = (peerId: string, token: string) => `${peerId}:${token}`;
function rememberAnswer(peerId: string, token: string) {
  answerTokens.add(answerKey(peerId, token));
  if (answerTokens.size > 50) answerTokens.delete(answerTokens.values().next().value as string);
}

// A phone runs ONE Nearby Interaction session. While a Find screen is open it owns it;
// otherwise the background responder (useUwbResponder) may use it to answer whoever is
// looking for me.
let findClaim: { peerId: string } | null = null;
const claimListeners = new Set<() => void>();
function claimForFind(peerId: string): () => void {
  findClaim = { peerId };
  claimListeners.forEach((l) => l()); // synchronous: the responder stops before Find starts
  return () => {
    if (findClaim?.peerId === peerId) findClaim = null;
    claimListeners.forEach((l) => l());
  };
}

export function uwbSupported(): boolean {
  try {
    return !!NearbyInteraction?.isSupported();
  } catch {
    return false;
  }
}

/** What this phone's chip can do (null without the native module, e.g. Expo Go). */
export function uwbCapabilities() {
  try {
    return NearbyInteraction?.capabilities() ?? null;
  } catch {
    return null;
  }
}

/** Run UWB ranging with `peerId` while the screen is open. */
export function useUwb(peerId: string): UwbState {
  const [s, setS] = useState<UwbState>(() => ({ ...INITIAL, phase: uwbSupported() ? "waiting" : "unsupported" }));
  const lastReading = useRef(0);

  useEffect(() => {
    const ni = NearbyInteraction;
    if (!ni || !uwbSupported()) return;
    let alive = true;
    let myToken: string | null = null;
    let peerToken: string | null = null;
    let lastPost = 0;
    let finished = false;
    const release = claimForFind(peerId);
    const patch = (p: Partial<UwbState>) => {
      if (alive) setS((cur) => ({ ...cur, ...p }));
    };

    const startWith = async (token: string) => {
      peerToken = token;
      try {
        await ensureCameraForDirection();
        const r = await ni.start(token, {});
        patch({ phase: "connecting", cameraAssistance: r.cameraAssistance, camAuth: camAuthNow(), lastError: lastNativeError() });
      } catch {
        peerToken = null; // bad/old token: try again on the next poll
      }
    };
    // Ask for the camera as soon as Find opens (not only once their phone answers).
    void ensureCameraForDirection().then(() => patch({ camAuth: camAuthNow() }));

    const tick = async () => {
      if (!alive || finished) return;
      try {
        if (!myToken) myToken = await ni.getDiscoveryToken();
        if (!myToken) return;
        const res =
          Date.now() - lastPost > REPOST_MS
            ? await api.uwbPost(peerId, myToken).then((r) => ((lastPost = Date.now()), r))
            : await api.uwbGet(peerId);
        if (!alive) return;
        const theirs = res.peer?.token ?? null;
        if (theirs) rememberAnswer(peerId, theirs);
        if (theirs && theirs !== peerToken) await startWith(theirs);
        if (!theirs && !peerToken) patch({ phase: "waiting" });
      } catch (e) {
        if (e instanceof ApiError && e.code === "not_at_same_event") patch({ gaveUp: true });
      }
    };

    const subs = [
      ni.addListener("onUpdate", (u) => {
        lastReading.current = Date.now();
        const az = u.azimuth ?? u.horizontalAngle;
        patch({
          phase: u.distance != null ? "ranging" : "connecting",
          distance: u.distance ?? null,
          azimuthDeg: az != null ? (az * 180) / Math.PI : null,
          vertical: u.vertical ?? null,
          dirSource: u.source ?? null,
          tracking: u.tracking ?? null,
        });
      }),
      ni.addListener("onState", (st) => {
        if (st.cameraAssistance != null) patch({ cameraAssistance: st.cameraAssistance });
        patch({ lastError: lastNativeError(), camAuth: camAuthNow() });
        if (st.state === "peerRemoved" && st.reason === "peerEnded") {
          // They left Find or their session restarted: wait for their next token.
          peerToken = null;
          patch({ phase: "waiting", distance: null, azimuthDeg: null });
        } else if (st.state === "invalidated") {
          if (st.reason === "denied") {
            finished = true;
            patch({ phase: "denied", gaveUp: true });
          } else if (st.reason === "unsupported") {
            finished = true;
            patch({ phase: "failed", gaveUp: true });
          }
          // Anything else: the module re-creates the session and sends onToken.
        }
      }),
      ni.addListener("onToken", ({ token }) => {
        myToken = token;
        lastPost = 0; // post the new token on the next tick
        void tick();
      }),
      ni.addListener("onConvergence", (c) => patch({ coach: c.converged ? [] : c.reasons })),
    ];

    void tick();
    const poll = setInterval(tick, POLL_MS);
    const giveUp = setTimeout(() => patch({ gaveUp: true }), UWB_WAIT_MS);
    // A reading that stops arriving (out of range, phone in a pocket) hands back to GPS.
    const stale = setInterval(() => {
      if (lastReading.current && Date.now() - lastReading.current > STALE_MS) {
        lastReading.current = 0;
        patch({ phase: peerToken ? "connecting" : "waiting", distance: null, azimuthDeg: null });
      }
    }, 1000);

    return () => {
      alive = false;
      clearInterval(poll);
      clearInterval(stale);
      clearTimeout(giveUp);
      subs.forEach((sub) => sub.remove());
      void ni.stop().catch(() => {});
      void api.uwbDelete(peerId).catch(() => {});
      release();
    };
  }, [peerId]);

  return s;
}

/** "3.2 m", "45 cm". */
export function formatUwb(d: number): string {
  return d < 1 ? `${Math.max(1, Math.round(d * 100))} cm` : `${d.toFixed(1)} m`;
}

/** Hot/cold for UWB distances (finer than the GPS scale). */
export function uwbPulse(d: number): { every: number; label: string; strong: boolean } {
  if (d > 10) return { every: 1600, label: "Warm", strong: false };
  if (d > 5) return { every: 1000, label: "Warmer", strong: false };
  if (d > 2) return { every: 600, label: "Hot", strong: true };
  if (d > 0.8) return { every: 350, label: "Very hot!", strong: true };
  return { every: 200, label: "Right here!", strong: true };
}

const RESPOND_POLL_MS = 3_000;

/**
 * The other half of UWB Find: while the app is open (any screen), answer whoever at my event
 * is looking for me, so they get a precise arrow without me opening anything. My phone runs
 * the session without camera assistance (only the finder needs direction). Returns the first
 * name of who's finding me, for a small "finding you" pill.
 */
export function useUwbResponder(enabled: boolean): string | null {
  const [finder, setFinder] = useState<string | null>(null);

  useEffect(() => {
    const ni = NearbyInteraction;
    if (!enabled || !ni || !uwbSupported()) return;
    let alive = true;
    let foreground = AppState.currentState === "active";
    let peer: { id: string; token: string } | null = null;
    let myToken: string | null = null;
    let lastPost = 0;
    let busy = false;

    const drop = (withdraw: boolean) => {
      if (!peer) return;
      const id = peer.id;
      peer = null;
      myToken = null;
      void ni.stop().catch(() => {});
      if (withdraw) void api.uwbDelete(id).catch(() => {});
      if (alive) setFinder(null);
    };

    const tick = async () => {
      if (!alive || !foreground || findClaim || busy) return;
      busy = true;
      try {
        const { finders: all } = await api.uwbIncoming();
        if (!alive || findClaim) return;
        // Skip answers to my own (now closed) searches: see answerTokens.
        const finders = all.filter((x) => !answerTokens.has(answerKey(x.id, x.token)));
        const f = finders[0] ?? null;
        if (!f || (peer && peer.id !== f.id)) drop(true); // they closed Find / someone else now
        if (!f) return;
        if (!peer || peer.token !== f.token) {
          peer = { id: f.id, token: f.token };
          if (!myToken) myToken = await ni.getDiscoveryToken();
          if (!alive || findClaim || !myToken || peer?.id !== f.id) return;
          await api.uwbPost(f.id, myToken);
          lastPost = Date.now();
          await ni.start(f.token, { cameraAssistance: false });
          if (alive) setFinder(f.name);
        } else if (myToken && Date.now() - lastPost > REPOST_MS) {
          await api.uwbPost(f.id, myToken);
          lastPost = Date.now();
        }
      } catch {
        if (peer) peer.token = ""; // bad token / network: retry on the next poll
      } finally {
        busy = false;
      }
    };

    // Find opened: hand the session over. Keep my token if it's for the same person (Find
    // posts a fresh one right away), otherwise withdraw it.
    const onClaim = () => {
      if (findClaim) drop(findClaim.peerId !== peer?.id);
      else void tick();
    };
    claimListeners.add(onClaim);

    const subs = [
      ni.addListener("onToken", ({ token }) => {
        if (!peer || findClaim) return;
        myToken = token;
        lastPost = 0;
        void tick();
      }),
      ni.addListener("onState", (st) => {
        if (peer && !findClaim && st.state === "peerRemoved" && st.reason === "peerEnded") peer.token = "";
      }),
    ];
    const appState = AppState.addEventListener("change", (st) => {
      foreground = st === "active";
      if (foreground) void tick();
    });

    void tick();
    const poll = setInterval(tick, RESPOND_POLL_MS);
    return () => {
      alive = false;
      clearInterval(poll);
      claimListeners.delete(onClaim);
      subs.forEach((sub) => sub.remove());
      appState.remove();
      if (!findClaim) drop(true);
    };
  }, [enabled]);

  return finder;
}
