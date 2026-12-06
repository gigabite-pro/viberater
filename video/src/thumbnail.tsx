// YouTube thumbnail (1280×720) with two real frames from the demo recordings.
import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { C, F } from "./theme";
import { PaperBg, Puck } from "./ui/kit";

function Shot({ src, rot, left, top, h, label }: { src: string; rot: number; left: number; top: number; h: number; label: string }) {
  const w = h * 0.5625;
  return (
    <div style={{ position: "absolute", left, top, transform: `rotate(${rot}deg)` }}>
      <div style={{ background: C.white, border: `5px solid ${C.ink}`, borderRadius: 26, padding: 9, boxShadow: `12px 12px 0 ${C.ink}` }}>
        <div style={{ width: w, height: h, borderRadius: 18, overflow: "hidden" }}>
          <Img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        </div>
        <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 22, textAlign: "center", paddingTop: 6 }}>{label}</div>
      </div>
    </div>
  );
}

export function Thumbnail() {
  return (
    <AbsoluteFill style={{ width: 1280, height: 720 }}>
      <PaperBg />
      <div style={{ position: "absolute", right: -140, top: -120, width: 760, height: 760, borderRadius: "50%", background: C.sunshine, border: `5px solid ${C.ink}` }} />
      <Shot src="live/thumb-bump.jpg" rot={-6} left={700} top={70} h={500} label="the real bump" />
      <Shot src="live/thumb-find.jpg" rot={7} left={960} top={120} h={470} label="find my vibe-rater" />
      <div style={{ position: "absolute", left: 56, top: 56, width: 690 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 10, background: C.ink, color: C.paper, borderRadius: 999, padding: "8px 18px", fontFamily: F.mono, fontWeight: 700, fontSize: 24 }}>
          <span style={{ width: 14, height: 14, borderRadius: 7, background: C.tomato }} /> REAL DEMO · BUILT FOR STAN
        </div>
        <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 112, lineHeight: 0.92, letterSpacing: -5, marginTop: 26, color: C.ink }}>
          Bump
          <br />
          phones.
          <br />
          <span style={{ background: C.tomato, color: C.white, padding: "0 16px", borderRadius: 18, display: "inline-block", transform: "rotate(-2deg)", border: `5px solid ${C.ink}`, boxShadow: `8px 8px 0 ${C.ink}` }}>Meet your crew.</span>
        </div>
      </div>
      <div style={{ position: "absolute", left: 56, bottom: 44, display: "flex", alignItems: "center", gap: 16 }}>
        <Puck size={96} mood="cheer" />
        <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 64, letterSpacing: -3 }}>
          Vibe-<span style={{ color: C.tomato }}>Rater</span>
        </div>
      </div>
    </AbsoluteFill>
  );
}
