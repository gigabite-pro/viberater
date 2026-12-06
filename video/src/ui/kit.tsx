import React, { createContext, useContext } from "react";
import {
  AbsoluteFill,
  Easing,
  Html5Audio,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { C, F, heat } from "../theme";

// ---------------------------------------------------------------- layout
export const LayoutCtx = createContext<{ vertical: boolean }>({ vertical: false });
/** When a scene has real footage, Video.tsx provides a renderer for it; SceneFrame then shows the
 *  real clip in the phone's place (and drops the mock-only extras). Arg = phone scale. */
export const HeroCtx = createContext<((ps: number) => React.ReactNode) | null>(null);
export const useLayout = () => useContext(LayoutCtx);

// ---------------------------------------------------------------- motion helpers
export function useSpring(at: number, cfg: { damping?: number; stiffness?: number; mass?: number } = {}, dur?: number) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - at, fps, config: { damping: 14, stiffness: 160, mass: 0.8, ...cfg }, durationInFrames: dur });
}
export const sp = (frame: number, fps: number, at: number, cfg: { damping?: number; stiffness?: number; mass?: number } = {}) =>
  spring({ frame: frame - at, fps, config: { damping: 14, stiffness: 160, mass: 0.8, ...cfg } });

export const lerp = (frame: number, a: number, b: number, from = 0, to = 1, ease = Easing.bezier(0.33, 1, 0.68, 1)) =>
  interpolate(frame, [a, b], [from, to], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });

export const typed = (text: string, frame: number, start: number, cps = 18, fps = 30) => {
  const n = Math.max(0, Math.floor(((frame - start) / fps) * cps));
  return text.slice(0, n);
};

// ---------------------------------------------------------------- sound
export function Sfx({ at, src, volume = 0.6 }: { at: number; src: string; volume?: number }) {
  return (
    <Sequence from={Math.max(0, Math.round(at))} durationInFrames={90} layout="none">
      <Html5Audio src={staticFile(`sfx/${src}.wav`)} volume={volume} />
    </Sequence>
  );
}
export function TypeSfx({ at, chars, cps = 18, every = 2, volume = 0.25 }: { at: number; chars: number; cps?: number; every?: number; volume?: number }) {
  const out: React.ReactNode[] = [];
  for (let i = 0; i < chars; i += every) out.push(<Sfx key={i} at={at + (i / cps) * 30} src="type" volume={volume} />);
  return <>{out}</>;
}

// ---------------------------------------------------------------- text
export const T: React.FC<{ children: React.ReactNode; s?: number; w?: number; c?: string; mono?: boolean; style?: React.CSSProperties }> = ({
  children,
  s = 16,
  w = 500,
  c = C.ink,
  mono,
  style,
}) => (
  <div style={{ fontFamily: mono ? F.mono : F.display, fontSize: s, fontWeight: w, color: c, lineHeight: 1.2, ...style }}>{children}</div>
);

// ---------------------------------------------------------------- background
export function PaperBg({ tint = C.paper, dots = true }: { tint?: string; dots?: boolean }) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: tint }}>
      {dots ? (
        <AbsoluteFill
          style={{
            backgroundImage: `radial-gradient(${C.ink}22 2px, transparent 2.5px)`,
            backgroundSize: "36px 36px",
            backgroundPosition: `${frame * 0.4}px ${frame * 0.25}px`,
            opacity: 0.6,
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
}

// ---------------------------------------------------------------- phone
export const PW = 390;
export const PH = 844;

export function StatusBar({ dark, time = "9:41" }: { dark?: boolean; time?: string }) {
  const c = dark ? C.white : C.ink;
  return (
    <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 50, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 30px 0 38px", zIndex: 50 }}>
      <div style={{ fontFamily: "-apple-system, system-ui", fontWeight: 600, fontSize: 16, color: c }}>{time}</div>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <svg width="18" height="11" viewBox="0 0 18 11">
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={i * 4.7} y={8 - i * 2.6} width="3.2" height={3 + i * 2.6} rx="0.8" fill={c} />
          ))}
        </svg>
        <svg width="16" height="11" viewBox="0 0 16 11">
          <path d="M8 10.5 L5.6 8 A3.4 3.4 0 0 1 10.4 8 Z" fill={c} />
          <path d="M3.4 5.9 A6.6 6.6 0 0 1 12.6 5.9 L11.2 7.3 A4.6 4.6 0 0 0 4.8 7.3 Z" fill={c} />
          <path d="M1.2 3.7 A9.6 9.6 0 0 1 14.8 3.7 L13.4 5.1 A7.6 7.6 0 0 0 2.6 5.1 Z" fill={c} />
        </svg>
        <svg width="27" height="13" viewBox="0 0 27 13">
          <rect x="0.5" y="0.5" width="22" height="12" rx="3.5" fill="none" stroke={c} strokeOpacity="0.4" />
          <rect x="2.5" y="2.5" width="16" height="8" rx="2" fill={c} />
          <rect x="24" y="4.5" width="2" height="4" rx="1" fill={c} fillOpacity="0.4" />
        </svg>
      </div>
    </div>
  );
}

export function Phone({
  children,
  scale = 1,
  bg = C.paper,
  darkStatus,
  style,
  noStatus,
  glow,
  solidStatus,
}: {
  children?: React.ReactNode;
  scale?: number;
  bg?: string;
  darkStatus?: boolean;
  style?: React.CSSProperties;
  noStatus?: boolean;
  glow?: string;
  solidStatus?: boolean;
}) {
  const bezel = 13;
  return (
    <div style={{ width: (PW + bezel * 2) * scale, height: (PH + bezel * 2) * scale, position: "relative", ...style }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: PW + bezel * 2,
          height: PH + bezel * 2,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          borderRadius: 68,
          background: C.ink,
          boxShadow: `${glow ? `0 0 0 6px ${glow}, ` : ""}22px 26px 0 rgba(17,17,17,0.14), inset 0 0 0 2px #3a3a3a`,
        }}
      >
        {/* side buttons */}
        <div style={{ position: "absolute", left: -4, top: 170, width: 4, height: 60, borderRadius: 2, background: "#2a2a2a" }} />
        <div style={{ position: "absolute", left: -4, top: 245, width: 4, height: 60, borderRadius: 2, background: "#2a2a2a" }} />
        <div style={{ position: "absolute", right: -4, top: 210, width: 4, height: 96, borderRadius: 2, background: "#2a2a2a" }} />
        <div
          style={{
            position: "absolute",
            left: bezel,
            top: bezel,
            width: PW,
            height: PH,
            borderRadius: 55,
            overflow: "hidden",
            background: bg,
          }}
        >
          {children}
          {solidStatus ? <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 54, background: bg, zIndex: 45 }} /> : null}
          {noStatus ? null : <StatusBar dark={darkStatus} />}
          {/* dynamic island */}
          <div style={{ position: "absolute", top: 11, left: PW / 2 - 62, width: 124, height: 36, borderRadius: 20, background: "#000", zIndex: 60 }} />
          {/* home indicator */}
          <div style={{ position: "absolute", bottom: 8, left: PW / 2 - 70, width: 140, height: 5, borderRadius: 3, background: darkStatus ? "#fff" : "#111", opacity: 0.85, zIndex: 60 }} />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- chunky UI (app style)
export function Chunky({
  children,
  bg = C.tomato,
  fg = C.white,
  pressAt,
  small,
  style,
  radius = 16,
}: {
  children: React.ReactNode;
  bg?: string;
  fg?: string;
  pressAt?: number;
  small?: boolean;
  style?: React.CSSProperties;
  radius?: number;
}) {
  const frame = useCurrentFrame();
  const p = pressAt === undefined ? 0 : interpolate(frame, [pressAt - 2, pressAt, pressAt + 5, pressAt + 10], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "relative", paddingRight: 4, paddingBottom: 4, ...style }}>
      <div style={{ position: "absolute", left: 4, top: 4, right: 0, bottom: 0, background: C.ink, borderRadius: radius }} />
      <div
        style={{
          position: "relative",
          transform: `translate(${p * 4}px, ${p * 4}px)`,
          background: bg,
          color: fg,
          border: `2px solid ${C.ink}`,
          borderRadius: radius,
          padding: small ? "10px 16px" : "16px 20px",
          fontFamily: F.display,
          fontWeight: 800,
          fontSize: small ? 15 : 18,
          textAlign: "center",
          letterSpacing: 0.2,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function Card({ children, bg = C.white, style, pad = 16, radius = 22 }: { children: React.ReactNode; bg?: string; style?: React.CSSProperties; pad?: number; radius?: number }) {
  return (
    <div style={{ position: "relative", paddingRight: 4, paddingBottom: 4, ...style }}>
      <div style={{ position: "absolute", left: 4, top: 4, right: 0, bottom: 0, background: C.ink, borderRadius: radius }} />
      <div style={{ position: "relative", background: bg, border: `2px solid ${C.ink}`, borderRadius: radius, padding: pad, overflow: "hidden" }}>{children}</div>
    </div>
  );
}

export function Pill({ children, bg = C.white, fg = C.ink, style }: { children: React.ReactNode; bg?: string; fg?: string; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        border: `2px solid ${C.ink}`,
        borderRadius: 999,
        padding: "4px 10px",
        background: bg,
        color: fg,
        fontFamily: F.display,
        fontWeight: 800,
        fontSize: 12,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function ScoreBadge({ score, size = 52 }: { score: number; size?: number }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        background: heat(score),
        border: `2px solid ${C.ink}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: F.mono,
        fontWeight: 700,
        fontSize: size * 0.34,
        color: score >= 75 ? C.white : C.ink,
        flexShrink: 0,
      }}
    >
      {score}
    </div>
  );
}

// ---------------------------------------------------------------- people (illustrated, no photos)
export type Who = "ana" | "liam" | "sarah" | "emma" | "maya" | "josh" | "jules" | "ben";
const PEOPLE: Record<Who, { skin: string; hair: string; bg: string; style: "long" | "short" | "bun" | "curly" | "buzz" }> = {
  ana: { skin: "#F2C9A0", hair: "#3B2416", bg: C.sunshine, style: "long" },
  liam: { skin: "#E8B48A", hair: "#C4752B", bg: "#8FD3B0", style: "short" },
  sarah: { skin: "#8D5A3B", hair: "#1E140E", bg: "#FF9E80", style: "curly" },
  emma: { skin: "#F5D5BC", hair: "#E2B04A", bg: "#9EC9FF", style: "bun" },
  maya: { skin: "#B97A52", hair: "#1A1110", bg: C.tomato, style: "long" },
  josh: { skin: "#6E4630", hair: "#111", bg: "#FFD98A", style: "buzz" },
  jules: { skin: "#D9A57C", hair: "#2B1A10", bg: "#B9E4C9", style: "bun" },
  ben: { skin: "#F0C8A8", hair: "#6B4A2E", bg: "#FFB3A1", style: "short" },
};
export const NAMES: Record<Who, string> = { ana: "Ana", liam: "Liam", sarah: "Sarah", emma: "Emma", maya: "Maya", josh: "Josh", jules: "Jules", ben: "Ben" };

export function Face({ who, size = 48, border = true, blur = 0, smile = true, bg }: { who: Who; size?: number; border?: boolean; blur?: number; smile?: boolean; bg?: string }) {
  const p = PEOPLE[who];
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: "hidden",
        border: border ? `2px solid ${C.ink}` : undefined,
        background: bg ?? p.bg,
        flexShrink: 0,
        filter: blur ? `blur(${blur}px)` : undefined,
      }}
    >
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        {p.style === "long" && <path d="M22 50 Q20 18 50 16 Q80 18 78 50 L82 100 L18 100 Z" fill={p.hair} />}
        {p.style === "curly" && (
          <g fill={p.hair}>
            {[...Array(9)].map((_, i) => (
              <circle key={i} cx={50 + 30 * Math.cos((i / 9) * Math.PI * 2 - Math.PI)} cy={40 + 24 * Math.sin((i / 9) * Math.PI * 2 - Math.PI) * 0.9} r="14" />
            ))}
          </g>
        )}
        {p.style === "bun" && <circle cx="50" cy="14" r="12" fill={p.hair} />}
        {/* neck + shoulders */}
        <path d="M14 100 Q16 78 50 76 Q84 78 86 100 Z" fill={C.ink} />
        <rect x="42" y="60" width="16" height="18" fill={p.skin} />
        {/* head */}
        <ellipse cx="50" cy="46" rx="22" ry="25" fill={p.skin} />
        {p.style === "short" && <path d="M27 42 Q28 18 52 19 Q74 20 73 40 Q62 30 48 31 Q36 32 27 42 Z" fill={p.hair} />}
        {p.style === "buzz" && <path d="M28 38 Q30 20 50 20 Q70 20 72 38 Q60 28 50 28 Q40 28 28 38 Z" fill={p.hair} />}
        {(p.style === "long" || p.style === "bun") && <path d="M27 44 Q28 20 50 20 Q72 20 73 44 Q66 30 50 29 Q34 30 27 44 Z" fill={p.hair} />}
        {p.style === "curly" && <path d="M28 40 Q32 22 50 22 Q68 22 72 40 Q60 32 50 32 Q40 32 28 40 Z" fill={p.hair} />}
        <ellipse cx="41" cy="48" rx="2.8" ry="3.4" fill={C.ink} />
        <ellipse cx="59" cy="48" rx="2.8" ry="3.4" fill={C.ink} />
        {smile ? <path d="M42 58 Q50 65 58 58" stroke={C.ink} strokeWidth="2.6" fill="none" strokeLinecap="round" /> : <path d="M44 60 L56 60" stroke={C.ink} strokeWidth="2.6" strokeLinecap="round" />}
        <circle cx="35" cy="55" r="3.5" fill={C.tomato} opacity="0.25" />
        <circle cx="65" cy="55" r="3.5" fill={C.tomato} opacity="0.25" />
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------- Puck
export function Puck({ size = 140, mood = "idle", spin = 0 }: { size?: number; mood?: "idle" | "thinking" | "cheer"; spin?: number }) {
  const fill = mood === "cheer" ? C.tomato : C.sunshine;
  return (
    <div style={{ width: size, height: size, position: "relative" }}>
      <svg width={size} height={size} viewBox="0 0 100 100">
        <circle cx="52" cy="52" r="44" fill={C.ink} />
        <circle cx="48" cy="48" r="44" fill={fill} stroke={C.ink} strokeWidth="3" />
        <circle cx="48" cy="48" r="30" fill="none" stroke={C.ink} strokeOpacity={0.18} strokeWidth="2" />
        <circle cx="48" cy="48" r="16" fill="none" stroke={C.ink} strokeOpacity={0.18} strokeWidth="2" />
        {mood === "thinking" ? (
          <path transform={`rotate(${spin} 48 48)`} d="M48 48 L48 6 A42 42 0 0 1 78 18 Z" fill={C.tomato} fillOpacity={0.35} />
        ) : null}
        {mood === "cheer" ? (
          <>
            <path d="M30 44 Q36 36 42 44" stroke={C.ink} strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M54 44 Q60 36 66 44" stroke={C.ink} strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M34 60 Q48 76 62 60 Z" fill={C.ink} />
          </>
        ) : (
          <>
            <ellipse cx="36" cy="42" rx="6" ry={mood === "thinking" ? 4 : 7.5} fill={C.ink} />
            <ellipse cx="60" cy="42" rx="6" ry={mood === "thinking" ? 4 : 7.5} fill={C.ink} />
            <circle cx="38" cy="39.5" r="2" fill={C.white} />
            <circle cx="62" cy="39.5" r="2" fill={C.white} />
            {mood === "thinking" ? <circle cx="48" cy="64" r="3.5" fill={C.ink} /> : <path d="M40 62 Q48 68 56 62" stroke={C.ink} strokeWidth="3.5" fill="none" strokeLinecap="round" />}
          </>
        )}
      </svg>
    </div>
  );
}

// ---------------------------------------------------------------- tap indicator (inside phone coords)
export function Tap({ x, y, at, size = 54 }: { x: number; y: number; at: number; size?: number }) {
  const frame = useCurrentFrame();
  const f = frame - at;
  if (f < -10 || f > 22) return null;
  const appear = interpolate(f, [-10, -4, 0, 4, 22], [0, 1, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const press = interpolate(f, [-3, 0, 5], [1, 0.78, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const ring = interpolate(f, [0, 18], [0.6, 2.4], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const ringO = interpolate(f, [0, 18], [0.8, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, pointerEvents: "none", zIndex: 80 }}>
      {f >= 0 ? (
        <div style={{ position: "absolute", inset: 0, borderRadius: "50%", border: `4px solid ${C.tomato}`, transform: `scale(${ring})`, opacity: ringO }} />
      ) : null}
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: "50%",
          background: "rgba(17,17,17,0.28)",
          border: "3px solid rgba(255,255,255,0.9)",
          transform: `scale(${press})`,
          opacity: appear,
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------- captions
export function Caption({
  step,
  kicker,
  lines,
  sub,
  at = 0,
  align = "left",
  size,
  width,
}: {
  step?: string;
  kicker?: string;
  lines: (string | { hi: string; c?: string })[][];
  sub?: string;
  at?: number;
  align?: "left" | "center";
  size?: number;
  width?: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const fs = size ?? (vertical ? 82 : 88);
  let wi = 0;
  const chip = sp(frame, fps, at, { damping: 18 });
  return (
    <div style={{ width: width ?? (vertical ? 940 : 720), textAlign: align, display: "flex", flexDirection: "column", alignItems: align === "center" ? "center" : "flex-start", gap: vertical ? 20 : 26 }}>
      {step || kicker ? (
        <div style={{ display: "flex", gap: 12, alignItems: "center", opacity: chip, transform: `translateY(${(1 - chip) * 16}px)` }}>
          {step ? (
            <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 22, background: C.ink, color: C.paper, borderRadius: 999, padding: "6px 14px" }}>{step}</div>
          ) : null}
          {kicker ? <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 22, letterSpacing: 1.5, color: C.ink, textTransform: "uppercase" }}>{kicker}</div> : null}
        </div>
      ) : null}
      <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: fs, lineHeight: 1.0, letterSpacing: -fs * 0.035, color: C.ink }}>
        {lines.map((line, li) => (
          <div key={li} style={{ display: "flex", flexWrap: "wrap", justifyContent: align === "center" ? "center" : "flex-start", columnGap: fs * 0.24 }}>
            {line.map((w, i) => {
              const idx = wi++;
              const s = sp(frame, fps, at + 4 + idx * 2.5, { damping: 13, stiffness: 170 });
              const isHi = typeof w !== "string";
              const text = isHi ? w.hi : w;
              const hiW = isHi ? lerp(frame, at + 10 + idx * 2.5, at + 22 + idx * 2.5) : 0;
              return (
                <span key={i} style={{ display: "inline-block", position: "relative", transform: `translateY(${(1 - s) * 50}px) rotate(${(1 - s) * 4}deg)`, opacity: Math.min(1, s * 1.4), paddingBottom: fs * 0.08 }}>
                  {isHi ? (
                    <span
                      style={{
                        position: "absolute",
                        left: -fs * 0.08,
                        right: -fs * 0.08,
                        top: fs * 0.12,
                        bottom: fs * 0.04,
                        background: w.c ?? C.sunshine,
                        transformOrigin: "left center",
                        transform: `scaleX(${hiW}) rotate(-1deg)`,
                        borderRadius: 6,
                        zIndex: 0,
                      }}
                    />
                  ) : null}
                  <span style={{ position: "relative", zIndex: 1 }}>{text}</span>
                </span>
              );
            })}
          </div>
        ))}
      </div>
      {sub ? (
        <div
          style={{
            fontFamily: F.display,
            fontWeight: 500,
            fontSize: vertical ? 38 : 34,
            lineHeight: 1.25,
            color: "#3d3a34",
            maxWidth: vertical ? 900 : 640,
            opacity: lerp(frame, at + 16, at + 30),
            transform: `translateY(${(1 - lerp(frame, at + 16, at + 30)) * 14}px)`,
          }}
        >
          {sub}
        </div>
      ) : null}
    </div>
  );
}

/** Standard scene: dotted paper, caption on one side, phone on the other (stacked in vertical). */
export function SceneFrame({
  caption,
  phone,
  side = "right",
  extra,
  tint,
  blob = C.sunshine,
  phoneScale,
  phoneShift = 0,
}: {
  caption: React.ReactNode;
  phone: React.ReactNode;
  side?: "left" | "right";
  extra?: React.ReactNode;
  tint?: string;
  blob?: string;
  phoneScale?: number;
  phoneShift?: number;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const enter = sp(frame, fps, 0, { damping: 16, stiffness: 120 });
  const blobS = sp(frame, fps, 2, { damping: 12, stiffness: 90 });
  const ps = phoneScale ?? (vertical ? 1.5 : 1.08);
  const phoneW = (PW + 26) * ps;
  const phoneH = (PH + 26) * ps;
  const hero = useContext(HeroCtx);
  if (hero) {
    phone = hero(ps);
    extra = null;
  }
  if (vertical) {
    return (
      <AbsoluteFill>
        <PaperBg tint={tint} />
        <div style={{ position: "absolute", left: 1080 / 2 - 420, top: 1920 - 1000, width: 840, height: 840, borderRadius: "50%", background: blob, transform: `scale(${blobS})`, border: `3px solid ${C.ink}` }} />
        <div style={{ position: "absolute", left: 70, top: 110 }}>{caption}</div>
        <div style={{ position: "absolute", left: (1080 - phoneW) / 2 + phoneShift, top: 1920 - phoneH + 260, transform: `translateY(${(1 - enter) * 300}px)` }}>{phone}</div>
        {extra}
      </AbsoluteFill>
    );
  }
  const phoneX = side === "right" ? 1920 - 250 - phoneW + phoneShift : 250 + phoneShift;
  const capX = side === "right" ? 150 : 1920 - 150 - 720;
  return (
    <AbsoluteFill>
      <PaperBg tint={tint} />
      <div
        style={{
          position: "absolute",
          left: phoneX + phoneW / 2 - 400,
          top: 540 - 400,
          width: 800,
          height: 800,
          borderRadius: "50%",
          background: blob,
          border: `3px solid ${C.ink}`,
          transform: `scale(${blobS})`,
        }}
      />
      <div style={{ position: "absolute", left: capX, top: 0, height: 1080, display: "flex", alignItems: "center" }}>{caption}</div>
      <div style={{ position: "absolute", left: phoneX, top: (1080 - phoneH) / 2, transform: `translateY(${(1 - enter) * 260}px) rotate(${(1 - enter) * (side === "right" ? 6 : -6)}deg)` }}>{phone}</div>
      {extra}
    </AbsoluteFill>
  );
}

/** A floating sticker/callout (outside the phone) with chunky style. */
export function Sticker({ children, at, x, y, rot = -4, bg = C.white, style }: { children: React.ReactNode; at: number; x: number; y: number; rot?: number; bg?: string; style?: React.CSSProperties }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = sp(frame, fps, at, { damping: 10, stiffness: 180 });
  if (frame < at) return null;
  return (
    <div style={{ position: "absolute", left: x, top: y, transform: `scale(${s}) rotate(${rot}deg)`, transformOrigin: "center", zIndex: 90, ...style }}>
      <Card bg={bg} pad={0} radius={20}>
        <div style={{ padding: "14px 20px", fontFamily: F.display, fontWeight: 800, fontSize: 30, color: C.ink, whiteSpace: "nowrap" }}>{children}</div>
      </Card>
    </div>
  );
}
