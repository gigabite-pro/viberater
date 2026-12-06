// Turns a raw `events` row into a ticker line (and, for the big moments, a full-screen flourish).
// Privacy: only first names from the payload / graph; sms bodies and numbers are never read.

export type StageEvent = { id: number; kind: string; payload: Record<string, unknown>; created_at: string };

export type Seg = string | { name: string };
export type Tone = "tomato" | "sunshine" | "paper" | "ink";

export type TickerItem = {
  key: string;
  emoji: string;
  segs: Seg[];
  tone: Tone;
  at: number;
  /** For collapsing bursts of texts into one line. */
  smsCount?: number;
  /** Texts that went out right after this action (shown as a badge, never their content). */
  texts?: number;
  /** People this line is about: tapping it selects the first one on the graph. */
  ids?: string[];
};

export type Flourish = {
  key: string;
  tone: "tomato" | "sunshine" | "ink";
  kicker: string;
  headline: string;
  sub: string;
  emoji: string;
  /** A photo shown in the card (photo bumps). */
  image?: string;
};

export type Ctx = {
  nameOf: (id: unknown) => string | null;
  lureTitle: (id: unknown) => string | null;
  creatorName: string | null;
};

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim().split(/\s+/)[0] : null);
const n = (name: string | null, fallback = "Someone"): Seg => ({ name: name ?? fallback });

export function describe(e: StageEvent, ctx: Ctx): { item: TickerItem | null; flourish: Flourish | null; touches: string[] } {
  const p = e.payload ?? {};
  const at = Date.parse(e.created_at) || Date.now();
  const key = `e${e.id}`;
  const item = (emoji: string, segs: Seg[], tone: Tone = "paper"): TickerItem => ({ key, emoji, segs, tone, at });
  const ids = (...vals: unknown[]) => vals.filter((v): v is string => typeof v === "string");

  switch (e.kind) {
    case "user_joined": {
      const who = str(p.name);
      const segs: Seg[] =
        p.via === "stan"
          ? ctx.creatorName
            ? [n(who), " joined via ", { name: `${ctx.creatorName}'s` }, " Vibe Pass"]
            : [n(who), " joined via the Vibe Pass"]
          : [n(who), " joined Vibe-Rater"];
      return { item: item("👋", segs, "sunshine"), flourish: null, touches: ids(p.userId) };
    }
    case "profile": {
      const tags = Array.isArray(p.tags) ? p.tags.filter((t): t is string => typeof t === "string").slice(0, 2) : [];
      const pretty = tags.map((t) => t.replace(/-/g, " ")).join(" + ");
      return {
        item: item("✨", pretty ? [n(str(p.name)), "'s vibe is in: ", pretty] : [n(str(p.name)), " set their vibe"]),
        flourish: null,
        touches: ids(p.userId),
      };
    }
    case "edge": {
      const a = str(p.aName) ?? ctx.nameOf(p.a);
      const b = str(p.bName) ?? ctx.nameOf(p.b);
      const touches = ids(p.a, p.b);
      if (p.source === "photo") {
        // The full-screen moment comes from the photo wall poller, with the actual photo in it.
        return { item: item("📸", [n(a), " + ", n(b), " bumped & snapped a pic"], "tomato"), flourish: null, touches };
      }
      if (p.source === "bump") return { item: item("🤝", [n(a), " + ", n(b), " bumped phones"], "tomato"), flourish: null, touches };
      if (p.source === "qr") return { item: item("🔗", [n(a), " + ", n(b), " connected"]), flourish: null, touches };
      if (p.source === "calendar") return { item: item("📅", [n(a), " + ", n(b), " have met before"]), flourish: null, touches };
      return { item: item("🔗", [n(a), " + ", n(b), " connected"]), flourish: null, touches };
    }
    case "checkin": {
      const title = ctx.lureTitle(p.lureId);
      const here = typeof p.here === "number" ? p.here : null;
      const segs: Seg[] = [n(str(p.name)), " checked in to ", title ? { name: title } : "the event"];
      if (here && here > 1) segs.push(` · ${here} here`);
      return { item: item("📍", segs, "sunshine"), flourish: null, touches: ids(p.userId) };
    }
    case "pods": {
      const title = typeof p.title === "string" ? p.title : ctx.lureTitle(p.lureId);
      const pods = Array.isArray(p.pods) ? p.pods : [];
      const people = pods.reduce((acc: number, x) => acc + (typeof (x as { size?: unknown }).size === "number" ? (x as { size: number }).size : 0), 0);
      const SW: Record<string, string> = { green: "🟢", yellow: "🟡", blue: "🔵", red: "🔴", purple: "🟣", orange: "🟠", brown: "🟤", black: "⚫" };
      const swatches = pods.map((x) => SW[String((x as { color?: unknown }).color)] ?? "⚪").join("");
      return {
        item: item("🎨", ["Pod time", title ? " at " : "", title ? { name: title } : "", `: ${people} people in ${pods.length} colour pods`], "tomato"),
        flourish: {
          key,
          tone: "ink",
          kicker: `🎨 Pod time${title ? ` · ${title}` : ""}`,
          headline: swatches || "Pods!",
          sub: `${people} people, ${pods.length} pods. Find the screens that match yours.`,
          emoji: "🎨",
        },
        touches: [],
      };
    }
    case "lure": {
      const creator = str(p.creator) ?? ctx.creatorName;
      const title = typeof p.title === "string" ? p.title : "an event";
      const fans = typeof p.fans === "number" ? p.fans : null;
      return {
        item: item("🎟️", [n(creator), " dropped ", { name: title }, fans ? ` · ${fans} fans texted` : ""], "ink"),
        flourish: {
          key,
          tone: "ink",
          kicker: `🎟️ ${creator ?? "A creator"} dropped an event`,
          headline: title,
          sub: fans ? `${fans} fans just got a text. Come check in.` : "Come check in.",
          emoji: "🎟️",
        },
        touches: [],
      };
    }
    case "intro_requested": {
      const r = str(p.requesterName) ?? ctx.nameOf(p.requesterId);
      const br = str(p.bridgeName) ?? ctx.nameOf(p.bridgeId);
      const t = ctx.nameOf(p.targetId);
      return {
        item: item("🙏", [n(r), " asked ", n(br), " to vouch them in to ", n(t, "someone new")]),
        flourish: null,
        touches: ids(p.requesterId, p.bridgeId, p.targetId),
      };
    }
    case "unblur": {
      const r = str(p.requesterName) ?? ctx.nameOf(p.requesterId);
      const t = str(p.targetName) ?? ctx.nameOf(p.targetId);
      const br = str(p.bridgeName) ?? ctx.nameOf(p.bridgeId);
      const score = typeof p.score === "number" ? p.score : null;
      return {
        item: item("🔓", [n(br), " vouched: ", n(r), " ↔ ", n(t), " unblurred!"], "tomato"),
        flourish: {
          key,
          tone: "tomato",
          kicker: `🔓 ${br ?? "A friend"} vouched`,
          headline: `${r ?? "Someone"} ↔ ${t ?? "someone"}`,
          sub: score ? `Unblurred! ${score}% vibe match.` : "Unblurred!",
          emoji: "🔓",
        },
        touches: ids(p.requesterId, p.targetId, p.bridgeId),
      };
    }
    case "declined":
      return { item: item("🙅", ["An intro was passed on. Plenty more vibes in the room."]), flourish: null, touches: [] };
    case "sms":
      return { item: { ...item("💬", ["A text went out"]), smsCount: 1 }, flourish: null, touches: [] };
    default:
      return { item: null, flourish: null, touches: [] };
  }
}

export function smsSegs(count: number): Seg[] {
  return [count === 1 ? "A text went out" : `${count} texts went out`];
}
