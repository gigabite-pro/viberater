// JS side of the local Nearby Interaction (UWB) module. In Expo Go (or on Android/web) the
// native module isn't there: `NearbyInteraction` is null and callers fall back to GPS.
import { requireOptionalNativeModule, type EventSubscription } from "expo";

export interface NIUpdate {
  /** Metres. Missing while the peer is out of line of sight / still converging. */
  distance?: number;
  /** Radians. 0 = straight out the back of the phone, + = to the right. */
  azimuth?: number;
  /** Radians. + = above the phone. */
  elevation?: number;
  /** Radians, camera-assisted sessions only: azimuth in the horizontal plane. */
  horizontalAngle?: number;
  vertical?: "same" | "above" | "below" | "aboveOrBelow";
  /** Where the azimuth came from: the UWB chip's 3D direction, its horizontal angle, or our
   *  ARKit world-position fallback (camera-assisted runs). */
  source?: "uwb" | "horizontal" | "world";
  /** Camera-assisted runs: ARKit tracking (normal | initializing | tooFast | lowDetail | …). */
  tracking?: string;
}

export interface NIState {
  state: "running" | "suspended" | "invalidated" | "peerRemoved";
  /** peerRemoved: timeout | peerEnded. invalidated: denied | sessionFailed | resourceTimeout | … */
  reason?: string;
  message?: string;
  cameraAssistance?: boolean;
  extendedDistance?: boolean;
  cameraAuth?: string;
}

export interface NIConvergence {
  converged: boolean;
  /** movement | horizontalSweep | verticalSweep | lighting */
  reasons: string[];
}

export interface NICapabilities {
  supported: boolean;
  precise: boolean;
  direction: boolean;
  cameraAssistance: boolean;
  extendedDistance: boolean;
}

type Events = {
  onUpdate: (e: NIUpdate) => void;
  onState: (e: NIState) => void;
  onConvergence: (e: NIConvergence) => void;
  /** The session was re-created and has a new token: send it to the peer again. */
  onToken: (e: { token: string }) => void;
};

interface NearbyInteractionNative {
  isSupported(): boolean;
  capabilities(): NICapabilities;
  getDiscoveryToken(): Promise<string | null>;
  start(peerToken: string, options: { cameraAssistance?: boolean; extendedDistance?: boolean }): Promise<{ cameraAssistance: boolean; extendedDistance: boolean }>;
  stop(): Promise<void>;
  /** authorized | denied | restricted | notDetermined (camera assistance needs it). */
  cameraAuth(): string;
  /** Prompts for camera access if not decided yet; resolves true if allowed. */
  requestCamera(): Promise<boolean>;
  /** Last session error (for the status line). */
  lastError(): string | null;
  addListener<K extends keyof Events>(event: K, listener: Events[K]): EventSubscription;
}

export const NearbyInteraction = requireOptionalNativeModule<NearbyInteractionNative>("NearbyInteraction");
