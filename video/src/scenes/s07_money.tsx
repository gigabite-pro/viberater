import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { C, F } from "../theme";
import { Caption, Card, PaperBg, Sfx, lerp, sp, useLayout } from "../ui/kit";

// ---------------------------------------------------------------- 17. growth potential (illustrative model)
// Bottom-up, every assumption on screen. 10k Stan creators:
//   Creator Pro   10,000 × $29/mo × 12                    = $3.48M
//   Event tickets 10,000 × 12 meetups × 40 fans × $20 × 5% = $4.80M
//   Brand UGC     10,000 × 4 deals × $1,000 × 10%          = $4.00M
//   Total ≈ $12.3M ARR · ×10 at 100k creators ≈ $123M ARR
const ROWS = [
  { k: "Creator Pro", how: "$29/mo · events, Pods, Audience DNA, Stanley feed", v: 3.48, c: C.tomato },
  { k: "Event tickets", how: "1 meetup/mo × 40 fans × $20 × 5% fee", v: 4.8, c: C.sunshine },
  { k: "Brand UGC matches", how: "1 deal/quarter × $1,000 × 10% fee", v: 4.0, c: C.mint },
];

const money = (m: number) => (m >= 100 ? `$${Math.round(m)}M` : `$${m.toFixed(1)}M`);

export function Money() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const total = ROWS.reduce((a, r, i) => a + r.v * lerp(frame, 40 + i * 22, 62 + i * 22), 0);
  const big = sp(frame, fps, 120, { damping: 10 });
  const scale = sp(frame, fps, 150, { damping: 11 });
  const W = vertical ? 940 : 900;

  const panel = (
    <div style={{ width: W, display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 22, letterSpacing: 1 }}>ARR AT 10,000 STAN CREATORS</div>
      {ROWS.map((r, i) => {
        const s = sp(frame, fps, 30 + i * 22, { damping: 14 });
        const fill = lerp(frame, 40 + i * 22, 62 + i * 22);
        return (
          <div key={r.k} style={{ opacity: s, transform: `translateX(${(1 - s) * 60}px)` }}>
            <Card pad={16} radius={20}>
              <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
                <div>
                  <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 30 }}>{r.k}</div>
                  <div style={{ fontFamily: F.mono, fontSize: 17, color: "#4a463e" }}>{r.how}</div>
                </div>
                <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 40 }}>{money(r.v * fill)}</div>
              </div>
              <div style={{ height: 18, marginTop: 10, border: `2px solid ${C.ink}`, borderRadius: 10, background: C.paper, overflow: "hidden" }}>
                <div style={{ width: `${(r.v / 4.8) * 100 * fill}%`, height: "100%", background: r.c }} />
              </div>
            </Card>
          </div>
        );
      })}
      <div style={{ display: "flex", gap: 18, alignItems: "stretch", flexWrap: "wrap" }}>
        <div style={{ transform: `scale(${big})`, transformOrigin: "left center" }}>
          <Card pad={18} radius={22} bg={C.ink}>
            <div style={{ fontFamily: F.mono, fontSize: 18, color: C.sunshine }}>TOTAL</div>
            <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 64, color: C.paper, lineHeight: 1 }}>{money(total)} ARR</div>
          </Card>
        </div>
        <div style={{ transform: `scale(${scale}) rotate(-2deg)`, transformOrigin: "left center", alignSelf: "center" }}>
          <Card pad={16} radius={22} bg={C.sunshine}>
            <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 34, lineHeight: 1.05 }}>
              100k creators → <span style={{ fontFamily: F.mono }}>$123M</span> ARR
            </div>
          </Card>
        </div>
      </div>
      <div style={{ fontFamily: F.mono, fontSize: 16, color: C.greyDeep, opacity: lerp(frame, 170, 185) }}>Illustrative bottom-up model · our assumptions, not projections</div>
    </div>
  );

  const caption = (
    <Caption
      step="17"
      kicker="Growth potential"
      lines={[["Every", "meetup"], ["is", { hi: "revenue.", c: C.mint }]]}
      sub="Stan creators have earned $550M+ online. Vibe-Rater turns their audience into IRL revenue: memberships, tickets and brand deals."
      at={4}
      width={vertical ? 940 : 640}
    />
  );

  return (
    <AbsoluteFill>
      <PaperBg />
      {vertical ? (
        <>
          <div style={{ position: "absolute", left: 70, top: 110 }}>{caption}</div>
          <div style={{ position: "absolute", left: 70, top: 760 }}>{panel}</div>
        </>
      ) : (
        <>
          <div style={{ position: "absolute", left: 120, top: 0, height: 1080, display: "flex", alignItems: "center" }}>{caption}</div>
          <div style={{ position: "absolute", left: 880, top: 0, height: 1080, display: "flex", alignItems: "center" }}>{panel}</div>
        </>
      )}
      {[30, 52, 74].map((a) => (
        <Sfx key={a} at={a} src="pop" volume={0.4} />
      ))}
      {[44, 50, 56, 66, 72, 78, 88, 94, 100].map((a) => (
        <Sfx key={a} at={a} src="tick" volume={0.2} />
      ))}
      <Sfx at={120} src="chime" volume={0.6} />
      <Sfx at={150} src="sparkle" volume={0.5} />
    </AbsoluteFill>
  );
}
