import React from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import { C, F, heat } from "../theme";
import { Caption, Card, Face, PaperBg, ScoreBadge, Sfx, lerp, sp, useLayout } from "../ui/kit";

// ---------------------------------------------------------------- the Vibe Score, explained
// Mirrors shared/src/score.ts with real constants. Worked example (Ana × Emma):
//   centered similarity S = 0.42  ->  t = ((S + 0.45) / 1.45)^0.65 = 0.717  ->  Base = 0.717 × 88 = 63.1
//   shared hashes, rarest first: Aftersun 9 · Past Lives 9×0.6 = 5.4 · Parkdale Roadrunners 8.8×0.36 = 3.2  ->  Rarity 17.6 (cap 18)
//   Score = round(63.1 + 17.6) = 81   (+3 when you're at the same venue, max 99)

const ANA = [...Array(48)].map((_, i) => Math.max(0.04, random(`a${i}`) ** 1.6));
const EMMA = ANA.map((v, i) => Math.max(0.04, Math.min(1, v * 0.75 + (random(`e${i}`) - 0.35) * 0.45)));
const CROWD = 0.3;

function Bars({ data, color, grow, centered, width, h = 90 }: { data: number[]; color: string; grow: number; centered: number; width: number; h?: number }) {
  const bw = width / data.length;
  return (
    <svg width={width} height={h}>
      {data.map((v, i) => {
        const g = Math.min(1, Math.max(0, grow * 1.6 - (i / data.length) * 0.6));
        const bh = v * h * g;
        const above = v > CROWD;
        const op = centered > 0 ? (above ? 1 : 1 - 0.75 * centered) : 1;
        return <rect key={i} x={i * bw + 1} y={h - bh} width={bw - 2} height={bh} rx={1.5} fill={color} stroke={C.ink} strokeWidth={1} opacity={op} />;
      })}
      {centered > 0 ? (
        <line x1={0} x2={width * centered} y1={h - CROWD * h} y2={h - CROWD * h} stroke={C.ink} strokeWidth={2.5} strokeDasharray="7 5" />
      ) : null}
    </svg>
  );
}

function Panel({ n, title, at, children, w, h }: { n: string; title: string; at: number; children: React.ReactNode; w: number; h: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = sp(frame, fps, at, { damping: 14 });
  return (
    <div style={{ width: w, opacity: s, transform: `translateY(${(1 - s) * 60}px)` }}>
      <Card pad={22} radius={24}>
        <div style={{ height: h, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ width: 40, height: 40, borderRadius: 20, background: C.ink, color: C.paper, fontFamily: F.mono, fontWeight: 700, fontSize: 20, display: "flex", alignItems: "center", justifyContent: "center" }}>{n}</div>
            <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 33, letterSpacing: -0.6 }}>{title}</div>
          </div>
          {children}
        </div>
      </Card>
    </div>
  );
}

const ITEMS = [
  { name: "Aftersun", who: "3 of 46 people", pts: 9.0, w: 1 },
  { name: "Past Lives", who: "3 of 46 · ×0.6", pts: 5.4, w: 0.6 },
  { name: "Parkdale Roadrunners", who: "4 of 46 · ×0.36", pts: 3.2, w: 0.36 },
];

export function Algo() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const P1 = 18;
  const P2 = 84;
  const P3 = 146;
  const pw = vertical ? 940 : 520;
  const ph = vertical ? 420 : 600;
  const barH = vertical ? 60 : 90;
  const barW = pw - 44;
  const grow = lerp(frame, P1 + 6, P1 + 30);
  const centered = lerp(frame, P1 + 30, P1 + 46);
  const sim = lerp(frame, P1 + 44, P1 + 60) * 0.42;
  const base = lerp(frame, P1 + 50, P1 + 64) * 63.1;
  const rarity = ITEMS.reduce((a, it, i) => a + it.pts * lerp(frame, P2 + 18 + i * 10, P2 + 26 + i * 10), 0);
  const eq = sp(frame, fps, P3 + 8, { damping: 12 });
  const badge = sp(frame, fps, P3 + 34, { damping: 8 });
  const total = Math.round(lerp(frame, P3 + 20, P3 + 36) * 80.7);

  const panel1 = (
    <Panel n="1" title="Vibe similarity" at={P1} w={pw} h={ph}>
      <div style={{ fontFamily: F.display, fontSize: vertical ? 20 : 23, color: "#3d3a34", lineHeight: 1.25 }}>Your 48-number Vibe Vectors, compared after subtracting the crowd average (centered cosine).</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: F.display, fontWeight: 800, fontSize: 19 }}>
          <Face who="ana" size={30} /> Ana
        </div>
        <Bars data={ANA} color={C.tomato} grow={grow} centered={centered} width={barW} h={barH} />
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: F.display, fontWeight: 800, fontSize: 19 }}>
          <Face who="emma" size={30} /> Emma
        </div>
        <Bars data={EMMA} color={C.sunshine} grow={grow} centered={centered} width={barW} h={barH} />
        <div style={{ fontFamily: F.mono, fontSize: 15, color: C.greyDeep, opacity: centered }}>- - - crowd average: liking what everyone likes doesn’t count</div>
      </div>
      <div style={{ marginTop: "auto", display: "flex", alignItems: "center", justifyContent: "space-between", background: C.paperDeep, border: `2px solid ${C.ink}`, borderRadius: 14, padding: "10px 14px", opacity: lerp(frame, P1 + 42, P1 + 50) }}>
        <span style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 24 }}>S = {sim.toFixed(2)}</span>
        <span style={{ fontFamily: F.display, fontWeight: 800, fontSize: 24 }}>
          Base <span style={{ fontFamily: F.mono }}>{base.toFixed(1)}</span>
          <span style={{ fontFamily: F.mono, fontSize: 14, color: C.greyDeep }}> / 88</span>
        </span>
      </div>
    </Panel>
  );

  const panel2 = (
    <Panel n="2" title="Rare things you share" at={P2} w={pw} h={ph}>
      <div style={{ fontFamily: F.display, fontSize: vertical ? 20 : 23, color: "#3d3a34", lineHeight: 1.25 }}>Shared hashed items. The rarer, the more points: up to 9 each, rarest first, each next one counts a bit less.</div>
      <div style={{ display: "flex", flexDirection: "column", gap: vertical ? 8 : 10 }}>
        {ITEMS.map((it, i) => {
          const s = lerp(frame, P2 + 14 + i * 10, P2 + 24 + i * 10);
          return (
            <div key={it.name} style={{ display: "flex", alignItems: "center", gap: 10, opacity: s, transform: `translateX(${(1 - s) * 30}px)` }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 21 }}>{it.name}</div>
                <div style={{ height: 10, borderRadius: 6, border: `2px solid ${C.ink}`, background: "#fff", overflow: "hidden", marginTop: 3 }}>
                  <div style={{ width: `${it.w * 100 * s}%`, height: "100%", background: C.tomato }} />
                </div>
              </div>
              <div style={{ fontFamily: F.mono, fontSize: 14, color: C.greyDeep, width: 150, textAlign: "right" }}>{it.who}</div>
              <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 23, width: 70, textAlign: "right" }}>+{it.pts.toFixed(1)}</div>
            </div>
          );
        })}
        <div style={{ display: "flex", alignItems: "center", gap: 10, opacity: lerp(frame, P2 + 46, P2 + 54) * 0.55 }}>
          <div style={{ flex: 1, fontFamily: F.display, fontWeight: 800, fontSize: 20, textDecoration: "line-through" }}>A chart-topper everyone plays</div>
          <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 23 }}>~0</div>
        </div>
      </div>
      <div style={{ marginTop: "auto", display: "flex", alignItems: "center", justifyContent: "space-between", background: C.paperDeep, border: `2px solid ${C.ink}`, borderRadius: 14, padding: "10px 14px", opacity: lerp(frame, P2 + 20, P2 + 28) }}>
        <span style={{ fontFamily: F.display, fontWeight: 800, fontSize: 24 }}>Rarity</span>
        <span style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 24 }}>
          +{rarity.toFixed(1)}
          <span style={{ fontSize: 14, color: C.greyDeep }}> / 18</span>
        </span>
      </div>
    </Panel>
  );

  const panel3 = (
    <Panel n="3" title="Your Vibe Score" at={P3} w={pw} h={ph}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: vertical ? 18 : 12, flex: 1, flexDirection: vertical ? "row" : "column" }}>
        <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: vertical ? 38 : 42, opacity: eq, transform: `scale(${0.8 + 0.2 * eq})`, whiteSpace: "nowrap" }}>
          63.1 + 17.6 =
        </div>
        <div style={{ transform: `scale(${badge}) rotate(${(1 - badge) * -30}deg)` }}>
          <ScoreBadge score={frame > P3 + 34 ? 81 : Math.max(1, total)} size={vertical ? 170 : 210} />
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, justifyContent: "center", opacity: lerp(frame, P3 + 44, P3 + 54) }}>
        {[
          ["< 50", 30],
          ["50+", 60],
          ["75+ hot", 90],
        ].map(([l, v]) => (
          <div key={l as string} style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 17, border: `2px solid ${C.ink}`, borderRadius: 999, padding: "5px 12px", background: heat(v as number), color: (v as number) >= 75 ? "#fff" : C.ink }}>
            {l as string}
          </div>
        ))}
      </div>
      <div style={{ fontFamily: F.display, fontSize: 20, color: "#3d3a34", textAlign: "center", opacity: lerp(frame, P3 + 50, P3 + 60) }}>+3 when you’re at the same event · max 99</div>
    </Panel>
  );

  const footer = (
    <div style={{ opacity: lerp(frame, P3 + 58, P3 + 70), fontFamily: F.display, fontWeight: 700, fontSize: vertical ? 27 : 30, textAlign: "center", color: C.ink }}>
      🔒 The server only sees numbers and hashes. <span style={{ background: C.sunshine, padding: "0 6px", borderRadius: 6 }}>Your phone</span> turns them back into “You both love Aftersun”.
    </div>
  );

  return (
    <AbsoluteFill>
      <PaperBg />
      {vertical ? (
        <>
          <div style={{ position: "absolute", left: 70, top: 70 }}>
            <Caption step="07" kicker="The algorithm · Vibe Score" lines={[["How", "the"], [{ hi: "Vibe Score" }, "works."]]} at={2} size={78} />
          </div>
          <div style={{ position: "absolute", left: 70, top: 330, display: "flex", flexDirection: "column", gap: 26 }}>
            {panel1}
            {panel2}
            {panel3}
          </div>
          <div style={{ position: "absolute", left: 70, right: 70, top: 1800 }}>{footer}</div>
        </>
      ) : (
        <>
          <div style={{ position: "absolute", left: 120, top: 56 }}>
            <Caption step="07" kicker="The algorithm · Vibe Score" lines={[["How", "the", { hi: "Vibe Score" }, "works."]]} at={2} size={78} width={1680} />
          </div>
          <div style={{ position: "absolute", left: 120, top: 250, display: "flex", gap: 40, alignItems: "flex-start" }}>
            {panel1}
            {panel2}
            {panel3}
          </div>
          <div style={{ position: "absolute", left: 120, right: 120, top: 975 }}>{footer}</div>
        </>
      )}
      {/* plus / equals connectors (horizontal) */}
      {!vertical ? (
        <>
          <Op x={120 + pw + 20} y={250 + 320} at={P2 - 4} c="+" />
          <Op x={120 + 2 * pw + 60} y={250 + 320} at={P3 - 4} c="=" />
        </>
      ) : null}
      <Sfx at={P1} src="pop" volume={0.5} />
      {[0, 6, 12, 18].map((d) => (
        <Sfx key={d} at={P1 + 8 + d} src="tick" volume={0.25} />
      ))}
      <Sfx at={P1 + 32} src="whoosh" volume={0.3} />
      <Sfx at={P2} src="pop" volume={0.5} />
      {[0, 10, 20].map((d) => (
        <Sfx key={d} at={P2 + 16 + d} src="boop" volume={0.35} />
      ))}
      <Sfx at={P3} src="pop" volume={0.5} />
      <Sfx at={P3 + 34} src="chime" volume={0.6} />
      <Sfx at={P3 + 36} src="sparkle" volume={0.4} />
    </AbsoluteFill>
  );
}

function Op({ x, y, at, c }: { x: number; y: number; at: number; c: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = sp(frame, fps, at, { damping: 9 });
  return (
    <div style={{ position: "absolute", left: x - 26, top: y - 26, width: 52, height: 52, borderRadius: 26, background: C.sunshine, border: `3px solid ${C.ink}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: F.mono, fontWeight: 700, fontSize: 32, transform: `scale(${s})`, zIndex: 5 }}>
      {c}
    </div>
  );
}

