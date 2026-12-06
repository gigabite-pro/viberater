export type IntroState = "PENDING_BRIDGE" | "APPROVED" | "INTRO_SENT" | "DECLINED";

export type EdgeSource = "bump" | "seed" | "stan" | "contact" | "qr";

/** Raw-ish data passed to /api/llm/interests. Never stored. */
export interface InterestsRequest {
  artists: { name: string; genres?: string[] }[];
  channels: { name: string; description?: string }[];
}

export interface OpenerRequest {
  /** Only the requester's own first name: the target is still blurred. */
  requesterName: string;
  bridgeName: string;
  /** Decoded shared items/interests, e.g. ["Kaytranada", "Run clubs"] */
  shared: string[];
}

/** A blurred 2nd-degree match as returned by GET /api/graph. */
export interface SecondDegreeMatch {
  targetId: string;
  /** Null while blurred (before the bridge says YES). */
  targetName: string | null;
  bridgeId: string;
  bridgeName: string;
  score: number;
  /** Positions in the requester's own uploaded entity list; the phone decodes these. */
  sharedIdx: number[];
  /** Interest slugs both people score highly on (not secret: they're coarse). */
  sharedInterests: string[];
  otherMutuals: number;
  /** The bridge and I have a bump photo together: a "warm" intro (ranked first). */
  warm?: boolean;
  /** Null if no intro requested yet. */
  introState: IntroState | null;
  /** Signed photo URL (relative to the API), only once unblurred. */
  avatarUrl?: string | null;
  /** 8px JPEG data URL: a few colours, no face. What blurred cards get. */
  avatarTiny?: string | null;
}
