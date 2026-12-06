import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { evolvePath, getLength, getPointAtLength } from "@remotion/paths";
import { C, F } from "../theme";
import { Caption, PaperBg, Sfx, lerp, sp, useLayout } from "../ui/kit";

// ---------------------------------------------------------------- architecture diagram
// One 1920×1080 diagram, used three ways: an animated video scene (horizontal), a left→right pan
// (vertical cut), and a still PNG (ArchitectureStill composition, rendered at 2× for Devpost/deck).

type Lane = "people" | "client" | "backend" | "data" | "ai";
const LANE: Record<Lane, { x: number; w: number; title: string; color: string; at: number }> = {
  people: { x: 40, w: 300, title: "PEOPLE & STAN", color: C.sunshine, at: 6 },
  client: { x: 420, w: 320, title: "CLIENTS", color: C.tomato, at: 14 },
  backend: { x: 820, w: 340, title: "BACKEND · VERCEL", color: C.ink, at: 22 },
  data: { x: 1240, w: 300, title: "DATA & STORAGE", color: C.mint, at: 30 },
  ai: { x: 1600, w: 290, title: "FEEDS & AI", color: "#9EC9FF", at: 38 },
};

type Node = { id: string; lane: Lane; y: number; h: number; icon: string; title: string; sub?: string; chips?: string[]; mono?: string[] };
const NODES: Node[] = [
  { id: "ig", lane: "people", y: 190, h: 74, icon: "📸", title: "Instagram story", sub: "Creator posts · fans comment VIBE" },
  { id: "stan", lane: "people", y: 304, h: 96, icon: "🎟️", title: "Stan Store", sub: "Vibe Pass lead magnet · comment-to-DM · perks link here" },
  { id: "zap", lane: "people", y: 440, h: 74, icon: "⚡", title: "Zapier", sub: "New Customer → webhook" },
  { id: "fan", lane: "people", y: 580, h: 74, icon: "💬", title: "Fan’s iPhone", sub: "iMessage / SMS" },
  { id: "relay", lane: "people", y: 716, h: 96, icon: "🖥️", title: "Mac iMessage relay", sub: "Messages.app sends · chat.db replies" },
  { id: "twilio", lane: "people", y: 880, h: 70, icon: "📶", title: "Twilio SMS", sub: "fallback transport" },

  { id: "app", lane: "client", y: 190, h: 330, icon: "📱", title: "Vibe-Rater iOS app", chips: ["Expo SDK 58 · React Native", "Expo Router", "three.js + R3F vibe map", "UWB Nearby Interaction (Swift)", "expo-camera · 20 s photo", "accelerometer bump", "on-phone hashing (sha256)"] },
  { id: "web", lane: "client", y: 560, h: 140, icon: "🌐", title: "Next.js web", chips: ["/get teaser + ticket", "/stage projector", "/creator dashboard"] },
  { id: "shared", lane: "client", y: 930, h: 110, icon: "🧩", title: "shared/ (TypeScript)", sub: "48 interests · Vibe Score · hashing, same code on phone + server" },

  {
    id: "api",
    lane: "backend",
    y: 190,
    h: 510,
    icon: "⚙️",
    title: "Next.js API routes",
    mono: [
      "/api/webhooks/stan",
      "/api/join · /api/auth/google",
      "/api/sync · /api/integrations",
      "/api/profile   vector + hashes",
      "/api/graph     2nd degree",
      "/api/bump · /api/bump/photo",
      "/api/intro     vouch YES/NO",
      "/api/events · checkin · nudges",
      "/api/find      GPS + UWB tokens",
      "/api/pods · /api/stage/*",
      "/api/creator · /api/stanley",
      "/api/mcp · /api/relay/*",
    ],
  },
  { id: "outbox", lane: "backend", y: 762, h: 96, icon: "📤", title: "Outbox queue", sub: "leases · retries · dedupe · no PII in logs" },

  { id: "db", lane: "data", y: 190, h: 240, icon: "🐘", title: "Supabase Postgres", chips: ["pgvector vector(48)", "users · edges · bumps", "intros · events · tickets", "pods · outbox · synced_items", "pair_bump() · second_degree()"] },
  { id: "rt", lane: "data", y: 455, h: 80, icon: "📡", title: "Supabase Realtime", sub: "broadcast: stage, user:<id>" },
  { id: "r2", lane: "data", y: 800, h: 90, icon: "🗂️", title: "Cloudflare R2", sub: "bump photos · avatars (signed URLs)" },
  { id: "priv", lane: "data", y: 920, h: 110, icon: "🔒", title: "Privacy by design", sub: "matching sees 48 numbers + peppered HMAC hashes, never names" },

  { id: "feeds", lane: "ai", y: 190, h: 250, icon: "🔌", title: "Composio + feeds", chips: ["Google Calendar sign-in", "Gmail vibe receipts", "YouTube · Spotify", "Strava", "Letterboxd · Hevy · Duolingo"] },
  { id: "llm", lane: "ai", y: 560, h: 130, icon: "🧠", title: "Claude Opus 5.5", sub: "via OpenRouter · interests · openers · content ideas" },
  { id: "stanley", lane: "ai", y: 740, h: 110, icon: "🤖", title: "Stanley (Stan AI)", sub: "MCP server · OpenAPI · briefing" },
];

type Edge = { d: string; label?: string; lx?: number; ly?: number; at: number; both?: boolean; dashed?: boolean; color?: string };
const hc = (ax: number, ay: number, bx: number, by: number) => {
  const dx = Math.max(30, Math.abs(bx - ax) * 0.5);
  return `M ${ax} ${ay} C ${ax + dx} ${ay}, ${bx - dx} ${by}, ${bx} ${by}`;
};
const hcl = (ax: number, ay: number, bx: number, by: number) => {
  const dx = Math.max(30, Math.abs(bx - ax) * 0.5);
  return `M ${ax} ${ay} C ${ax - dx} ${ay}, ${bx + dx} ${by}, ${bx} ${by}`;
};
const vc = (ax: number, ay: number, bx: number, by: number) => {
  const dy = Math.max(14, Math.abs(by - ay) * 0.5) * Math.sign(by - ay || 1);
  return `M ${ax} ${ay} C ${ax} ${ay + dy}, ${bx} ${by - dy}, ${bx} ${by}`;
};

const EDGES: Edge[] = [
  { d: vc(190, 264, 190, 304), label: "① comment VIBE → DM", lx: 190, ly: 284, at: 48 },
  { d: vc(190, 400, 190, 440), label: "② lead + #1 artist", lx: 190, ly: 420, at: 56 },
  { d: "M 340 477 C 392 477, 380 540, 432 540 L 728 540 C 790 540, 780 500, 820 500", label: "③ POST /api/webhooks/stan", lx: 650, ly: 540, at: 64 },
  { d: vc(1080, 700, 1080, 762), label: "④ teaser + ticket", lx: 1080, ly: 731, at: 74 },
  { d: "M 820 810 C 680 810, 470 764, 340 764", label: "⑤ relay pulls · posts replies", lx: 560, ly: 790, at: 82, both: true },
  { d: vc(190, 716, 190, 654), label: "⑥ text ⇄ reply VIBE", lx: 190, ly: 685, at: 90, both: true },
  { d: hc(340, 617, 420, 630), at: 98 },
  { d: vc(480, 560, 480, 520), at: 104 },
  { d: hc(740, 250, 820, 250), label: "⑦ profile", lx: 780, ly: 250, at: 110, both: true },
  { d: hc(740, 340, 820, 340), label: "bump", lx: 780, ly: 340, at: 114, both: true },
  { d: hc(740, 430, 820, 430), label: "vouch", lx: 780, ly: 430, at: 118, both: true },
  { d: "M 1120 190 C 1120 112, 1745 112, 1745 190", label: "⑧ Composio REST · sign-in + feeds", lx: 1432, ly: 131, at: 126, both: true },
  { d: hc(1160, 260, 1240, 260), label: "SQL", lx: 1200, ly: 260, at: 132, both: true },
  { d: hc(1160, 595, 1600, 625), label: "⑨ interests · openers · ideas", lx: 1390, ly: 612, at: 138, both: true },
  { d: hc(1160, 495, 1240, 495), label: "emit", lx: 1200, ly: 495, at: 144 },
  { d: "M 1390 535 C 1390 650, 1300 731, 1200 731 L 800 731 C 762 731, 768 660, 740 660", label: "⑩ live → /stage", lx: 893, ly: 731, at: 150 },
  { d: hc(1160, 685, 1240, 845), label: "photos", lx: 1196, ly: 778, at: 158 },
  { d: hc(1160, 650, 1600, 795), label: "⑪ Audience DNA → MCP", lx: 1400, ly: 735, at: 164 },
  { d: "M 860 858 C 860 905, 700 915, 340 915", label: "fallback", lx: 600, ly: 908, at: 170, dashed: true },
];

const Arrow = ({ x, y, angle, color }: { x: number; y: number; angle: number; color: string }) => (
  <path d="M -11 -7 L 2 0 L -11 7 Z" fill={color} stroke={color} strokeWidth={1.5} strokeLinejoin="round" transform={`translate(${x} ${y}) rotate(${(angle * 180) / Math.PI})`} />
);

function EdgeView({ e, frame, fast }: { e: Edge; frame: number; fast: number }) {
  const at = e.at * fast;
  const p = interpolate(frame, [at, at + 12 * fast], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (p <= 0) return null;
  const len = getLength(e.d);
  const ev = evolvePath(p, e.d);
  const color = e.color ?? C.ink;
  const pt = (l: number) => getPointAtLength(e.d, l) ?? { x: 0, y: 0 };
  const end = pt(len * p);
  const before = pt(Math.max(0, len * p - 4));
  const angle = Math.atan2(end.y - before.y, end.x - before.x);
  const s0 = pt(0);
  const s1 = pt(Math.min(len, 4));
  const angle0 = Math.atan2(s0.y - s1.y, s0.x - s1.x);
  // a packet travelling along the edge once it is drawn
  const t = ((frame - at) % 45) / 45;
  const pk = p >= 1 ? pt(len * t) : null;
  return (
    <g>
      <path d={e.d} fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" strokeDasharray={e.dashed ? "8 7" : ev.strokeDasharray} strokeDashoffset={e.dashed ? 0 : ev.strokeDashoffset} opacity={e.dashed ? p : 1} />
      <Arrow x={end.x} y={end.y} angle={angle} color={color} />
      {e.both && p >= 1 ? <Arrow x={s0.x} y={s0.y} angle={angle0} color={color} /> : null}
      {pk ? <circle cx={pk.x} cy={pk.y} r={5.5} fill={C.tomato} stroke={C.ink} strokeWidth={2} /> : null}
    </g>
  );
}

function Label({ e, frame, fast }: { e: Edge; frame: number; fast: number }) {
  if (!e.label || e.lx === undefined || e.ly === undefined) return null;
  const at = e.at * fast;
  const s = interpolate(frame, [at + 6 * fast, at + 12 * fast], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (s <= 0) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: e.lx,
        top: e.ly,
        transform: `translate(-50%, -50%) scale(${0.6 + 0.4 * s})`,
        opacity: s,
        background: C.white,
        border: `2px solid ${C.ink}`,
        borderRadius: 999,
        padding: "2px 9px",
        fontFamily: F.mono,
        fontWeight: 700,
        fontSize: 13,
        whiteSpace: "nowrap",
        zIndex: 20,
      }}
    >
      {e.label}
    </div>
  );
}

function NodeView({ n, frame, fps, fast }: { n: Node; frame: number; fps: number; fast: number }) {
  const lane = LANE[n.lane];
  const s = frame >= 9000 ? 1 : sp(frame, fps, lane.at * fast + (n.y - 190) / 60, { damping: 13 });
  const dark = n.lane === "backend";
  return (
    <div style={{ position: "absolute", left: lane.x, top: n.y, width: lane.w, height: n.h, transform: `scale(${s})`, opacity: Math.min(1, s * 1.5), zIndex: 10 }}>
      <div style={{ position: "absolute", inset: 0, transform: "translate(4px, 4px)", background: C.ink, borderRadius: 16 }} />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: dark ? C.ink : C.white,
          color: dark ? C.paper : C.ink,
          border: `2px solid ${C.ink}`,
          borderRadius: 16,
          overflow: "hidden",
          padding: "9px 12px",
          display: "flex",
          flexDirection: "column",
          gap: 5,
        }}
      >
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 7, background: lane.color, opacity: dark ? 0 : 1 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: F.display, fontWeight: 800, fontSize: 19, letterSpacing: -0.3, lineHeight: 1.05 }}>
          <span style={{ fontSize: 20 }}>{n.icon}</span>
          {n.title}
        </div>
        {n.sub ? <div style={{ fontFamily: F.display, fontWeight: 500, fontSize: 14, lineHeight: 1.2, color: dark ? "#d8d3c6" : "#4a463e" }}>{n.sub}</div> : null}
        {n.chips ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
            {n.chips.map((c) => (
              <div key={c} style={{ fontFamily: F.display, fontWeight: 700, fontSize: 13, border: `1.5px solid ${C.ink}`, borderRadius: 999, padding: "2px 8px", background: n.lane === "client" ? "#FFF1EC" : n.lane === "data" ? "#E8F7EE" : n.lane === "ai" ? "#EAF3FF" : C.paper }}>
                {c}
              </div>
            ))}
          </div>
        ) : null}
        {n.mono ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 4 }}>
            {n.mono.map((m) => (
              <div key={m} style={{ fontFamily: F.mono, fontWeight: 500, fontSize: 14.5, whiteSpace: "pre", color: C.paper }}>
                <span style={{ color: C.sunshine }}>›</span> {m}
              </div>
            ))}
            <div style={{ fontFamily: F.display, fontSize: 13, color: "#d8d3c6", marginTop: 6 }}>Node 22 serverless · stateless, signed tokens · rate limits</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** The 1920×1080 diagram itself. frameOverride ≥ 9000 renders the finished state (for the still). */
export function ArchDiagram({ frameOverride, fast = 1, title = true, step }: { frameOverride?: number; fast?: number; title?: boolean; step?: string }) {
  const cur = useCurrentFrame();
  const { fps } = useVideoConfig();
  const frame = frameOverride ?? cur;
  const done = frame >= 9000;
  return (
    <AbsoluteFill style={{ width: 1920, height: 1080 }}>
      <PaperBg />
      {title ? (
        <div style={{ position: "absolute", left: 40, top: 22 }}>
          <Caption step={step} kicker="Architecture · under the hood" lines={[["How", "it", "all", { hi: "connects." }]]} at={done ? -100 : 0} size={54} width={1100} />
        </div>
      ) : null}
      {/* lane headers */}
      {(Object.keys(LANE) as Lane[]).map((k) => {
        const l = LANE[k];
        const o = done ? 1 : lerp(frame, l.at * fast, l.at * fast + 10);
        return (
          <div key={k} style={{ position: "absolute", left: l.x, top: 163, opacity: o, display: "flex", alignItems: "center", gap: 8, fontFamily: F.mono, fontWeight: 700, fontSize: 15, letterSpacing: 1 }}>
            <span style={{ width: 12, height: 12, borderRadius: 6, background: l.color, border: `2px solid ${C.ink}` }} />
            {l.title}
          </div>
        );
      })}
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, zIndex: 15 }}>
        {EDGES.map((e, i) => (
          <EdgeView key={i} e={e} frame={done ? 9999 : frame} fast={fast} />
        ))}
      </svg>
      {NODES.map((n) => (
        <NodeView key={n.id} n={n} frame={done ? 9999 : frame} fps={fps} fast={fast} />
      ))}
      {EDGES.map((e, i) => (
        <Label key={i} e={e} frame={done ? 9999 : frame} fast={fast} />
      ))}
      {/* legend */}
      <div style={{ position: "absolute", left: 1600, top: 900, width: 290, display: "flex", flexDirection: "column", gap: 6, fontFamily: F.mono, fontSize: 13, opacity: done ? 1 : lerp(frame, 176 * fast, 190 * fast), zIndex: 12 }}>
        <div style={{ fontWeight: 700 }}>LEGEND</div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <svg width={44} height={10}>
            <line x1={2} y1={5} x2={36} y2={5} stroke={C.ink} strokeWidth={3} />
            <path d="M 33 0 L 43 5 L 33 10 Z" fill={C.ink} />
          </svg>
          request / data flow
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <svg width={44} height={10}>
            <line x1={2} y1={5} x2={42} y2={5} stroke={C.ink} strokeWidth={3} strokeDasharray="6 5" />
          </svg>
          fallback path
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <svg width={44} height={12}>
            <circle cx={22} cy={6} r={5} fill={C.tomato} stroke={C.ink} strokeWidth={2} />
          </svg>
          live traffic · ①–⑪ = the user flow
        </div>
      </div>
    </AbsoluteFill>
  );
}

/** Video scene (step 17): horizontal shows the whole diagram; vertical pans across it left → right. */
export function Arch() {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const sfx = (
    <>
      {[6, 14, 22, 30, 38].map((a) => (
        <Sfx key={a} at={a} src="pop" volume={0.3} />
      ))}
      {EDGES.filter((e) => e.label?.match(/^[①-⑪]/)).map((e) => (
        <Sfx key={e.at} at={e.at * 0.9} src="tick" volume={0.28} />
      ))}
      <Sfx at={150} src="whoosh" volume={0.3} />
    </>
  );
  if (!vertical) {
    return (
      <AbsoluteFill>
        <ArchDiagram step="18" fast={0.9} />
        {sfx}
      </AbsoluteFill>
    );
  }
  const pan = interpolate(frame, [24, 185], [0, -840], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => t * t * (3 - 2 * t) });
  return (
    <AbsoluteFill>
      <PaperBg />
      <div style={{ position: "absolute", left: 70, top: 90 }}>
        <Caption step="18" kicker="Architecture · under the hood" lines={[["How", "it", "all"], [{ hi: "connects." }]]} at={0} size={84} />
      </div>
      <div style={{ position: "absolute", left: 0, top: 430, width: 1080, height: 1000, overflow: "hidden", borderTop: `3px solid ${C.ink}`, borderBottom: `3px solid ${C.ink}` }}>
        <div style={{ position: "absolute", left: pan, top: -150, width: 1920, height: 1080 }}>
          <ArchDiagram title={false} fast={0.9} />
        </div>
      </div>
      <div style={{ position: "absolute", left: 70, right: 70, top: 1480, display: "flex", flexWrap: "wrap", gap: 12, opacity: lerp(frame, 60, 80) }}>
        {["Expo · React Native", "Next.js on Vercel", "Supabase + pgvector", "Realtime", "Cloudflare R2", "Composio", "Claude via OpenRouter", "iMessage relay", "Twilio", "Zapier", "Stan", "Stanley MCP"].map((t) => (
          <div key={t} style={{ fontFamily: F.display, fontWeight: 800, fontSize: 28, border: `2px solid ${C.ink}`, borderRadius: 999, padding: "6px 16px", background: C.white, boxShadow: `3px 3px 0 ${C.ink}` }}>
            {t}
          </div>
        ))}
      </div>
      {sfx}
    </AbsoluteFill>
  );
}

/** Still for Devpost / the deck. */
export function ArchitectureStill() {
  return <ArchDiagram frameOverride={9999} />;
}
