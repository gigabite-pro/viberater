// Social graphics for the lead magnet: "Comment VIBE for my Vibe Pass".
// StoryPost = 1080×1920 IG story (key content kept inside the safe zone, 250 px from top/bottom),
// FeedPost = 1080×1350 IG feed post. Rendered with `npx remotion still src/index.ts StoryPost out/…png`.
import React from "react";
import { AbsoluteFill } from "remotion";
import { C, F } from "./theme";
import { Face, PaperBg, Puck, Who } from "./ui/kit";

function Ticket({ scale = 1 }: { scale?: number }) {
  return (
    <div style={{ transform: `rotate(-4deg) scale(${scale})`, transformOrigin: "center" }}>
      <div style={{ position: "relative", width: 820 }}>
        <div style={{ position: "absolute", inset: 0, transform: "translate(12px, 12px)", background: C.ink, borderRadius: 36 }} />
        <div style={{ position: "relative", background: C.sunshine, border: `5px solid ${C.ink}`, borderRadius: 36, padding: "34px 40px", display: "flex", alignItems: "center", gap: 34 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 30, letterSpacing: 2 }}>VIBE PASS · FREE</div>
            <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 92, lineHeight: 0.95, letterSpacing: -3, margin: "10px 0 16px" }}>My next meetup</div>
            <div style={{ display: "flex" }}>
              {(["sarah", "emma", "liam", "josh", "ben"] as Who[]).map((w, i) => (
                <div key={w} style={{ marginLeft: i ? -22 : 0 }}>
                  <Face who={w} size={78} blur={i > 0 ? 4 : 0} />
                </div>
              ))}
              <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 34, alignSelf: "center", marginLeft: 18 }}>+ your crew</div>
            </div>
          </div>
          <div style={{ width: 4, alignSelf: "stretch", backgroundImage: `repeating-linear-gradient(${C.ink} 0 14px, transparent 14px 26px)` }} />
          <div style={{ fontSize: 120 }}>🎟️</div>
        </div>
      </div>
    </div>
  );
}

function Offer({ fs = 44 }: { fs?: number }) {
  return (
    <div style={{ position: "relative", width: 900 }}>
      <div style={{ position: "absolute", inset: 0, transform: "translate(10px, 10px)", background: C.ink, borderRadius: 30 }} />
      <div style={{ position: "relative", background: C.white, border: `5px solid ${C.ink}`, borderRadius: 30, padding: "28px 36px", textAlign: "center" }}>
        <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: fs, lineHeight: 1.12, letterSpacing: -1 }}>
          Join my community on Vibe-Rater and get <span style={{ background: C.tomato, color: C.white, padding: "0 12px", borderRadius: 12 }}>20% off</span> at my event.
        </div>
      </div>
    </div>
  );
}

function Logo({ size = 64 }: { size?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
      <Puck size={size * 1.3} mood="cheer" />
      <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: size, letterSpacing: -2.5 }}>
        Vibe-<span style={{ color: C.tomato }}>Rater</span>
      </div>
    </div>
  );
}

function CommentCta({ fs = 150 }: { fs?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
      <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: fs * 0.6, letterSpacing: -2, lineHeight: 1 }}>Comment</div>
      <div style={{ position: "relative", transform: "rotate(-3deg)" }}>
        <div style={{ position: "absolute", inset: 0, transform: "translate(14px, 14px)", background: C.ink, borderRadius: 34 }} />
        <div style={{ position: "relative", background: C.tomato, color: C.white, border: `6px solid ${C.ink}`, borderRadius: 34, padding: "4px 54px", fontFamily: F.display, fontWeight: 800, fontSize: fs * 1.45, letterSpacing: -6, lineHeight: 1.05 }}>
          VIBE
        </div>
      </div>
      <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: fs * 0.6, letterSpacing: -2, lineHeight: 1.05, textAlign: "center", marginTop: 26 }}>
        for my free <span style={{ background: C.sunshine, padding: "0 12px", borderRadius: 10 }}>Vibe Pass</span>
      </div>
    </div>
  );
}

const Perks = ({ fs = 38, offerLine = false }: { fs?: number; offerLine?: boolean }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 16, fontFamily: F.display, fontWeight: 700, fontSize: fs, lineHeight: 1.15 }}>
    <div>👀 See who in my crew shares your vibe</div>
    <div>📲 Bump phones to connect IRL</div>
    {offerLine ? <div>🎟️ 20% off for Vibe-Rater members</div> : null}
  </div>
);

export function StoryPost() {
  return (
    <AbsoluteFill style={{ width: 1080, height: 1920 }}>
      <PaperBg />
      <div style={{ position: "absolute", left: -180, top: 520, width: 760, height: 760, borderRadius: "50%", background: C.sunshine, border: `5px solid ${C.ink}` }} />
      <div style={{ position: "absolute", right: -220, top: 1080, width: 680, height: 680, borderRadius: "50%", background: C.tomato, border: `5px solid ${C.ink}` }} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 255, gap: 38 }}>
        <CommentCta fs={134} />
        <Ticket scale={0.9} />
        <Offer fs={44} />
        <div style={{ background: C.white, border: `5px solid ${C.ink}`, borderRadius: 30, padding: "22px 34px", boxShadow: `10px 10px 0 ${C.ink}` }}>
          <Perks fs={36} />
        </div>
        <div style={{ background: C.white, border: `5px solid ${C.ink}`, borderRadius: 999, padding: "6px 30px 6px 14px", boxShadow: `8px 8px 0 ${C.ink}` }}>
          <Logo size={54} />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

export function FeedPost() {
  return (
    <AbsoluteFill style={{ width: 1080, height: 1350 }}>
      <PaperBg />
      <div style={{ position: "absolute", left: -200, top: 380, width: 640, height: 640, borderRadius: "50%", background: C.sunshine, border: `5px solid ${C.ink}` }} />
      <div style={{ position: "absolute", right: -200, top: 820, width: 560, height: 560, borderRadius: "50%", background: C.tomato, border: `5px solid ${C.ink}` }} />
      <AbsoluteFill style={{ alignItems: "center", paddingTop: 70, gap: 46 }}>
        <CommentCta fs={118} />
        <Ticket scale={0.86} />
        <Offer fs={40} />
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 44, display: "flex", justifyContent: "center" }}>
        <Logo size={48} />
      </div>
    </AbsoluteFill>
  );
}
