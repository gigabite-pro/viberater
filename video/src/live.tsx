// Live footage slots: real recordings shown next to the rebuilt screens as a "● LIVE" inset.
// Drop a file at public/live/<file> and it appears in that scene; a missing file renders nothing,
// so the video always builds. See LIVE-CLIPS.md for what to record.
import React from "react";
import { Img, OffthreadVideo, Sequence, getStaticFiles, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, F } from "./theme";
import { PH, PW, Phone, sp, useLayout } from "./ui/kit";

export type Aspect = "screen" | "portrait" | "landscape";
export type LiveSlot = {
  /** file name inside public/live/ */
  file: string;
  /** what the inset says under the LIVE pill */
  label: string;
  aspect: Aspect;
  /** scene-local frame where the inset pops in, and how long it stays */
  at: number;
  dur: number;
  /** seconds to skip at the start of the clip, and playback speed (2 = twice as fast) */
  trim?: number;
  speed?: number;
  /** top-left position (1920×1080 frame) and width; vertical cut uses v* */
  x: number;
  y: number;
  w: number;
  vx: number;
  vy: number;
  vw: number;
  rot?: number;
  /** still image instead of a video, with its own height/width ratio and pill text */
  image?: boolean;
  /** "hero" (default): plays big in the phone's place for the whole scene; "inset": small card at x/y */
  mode?: "hero" | "inset";
  ratio?: number;
  pill?: string;
};

const RATIO: Record<Aspect, number> = { screen: 2556 / 1179, portrait: 16 / 9, landscape: 9 / 16 };

/** Scene id (timeline.ts) → slot. Positions avoid each scene's caption and phone. */
export const LIVE: Record<string, LiveSlot[]> = {
  story: [{ file: "01-ig-story.mp4", label: "the real IG post", aspect: "screen", at: 0, dur: 9999, x: 0, y: 0, w: 0, vx: 0, vy: 0, vw: 0 }],
  dm: [{ file: "02-stan-dm.mp4", label: "Stan's real auto-DM", aspect: "screen", at: 0, dur: 9999, x: 0, y: 0, w: 0, vx: 0, vy: 0, vw: 0 }],
  form: [{ file: "03-vibe-pass.mp4", label: "the real Vibe Pass on Stan", aspect: "screen", at: 0, dur: 9999, x: 0, y: 0, w: 0, vx: 0, vy: 0, vw: 0 }],
  imessage: [{ file: "04-imessage.mp4", label: "the real text + reply", aspect: "screen", at: 0, dur: 9999, x: 0, y: 0, w: 0, vx: 0, vy: 0, vw: 0 }],
  teaser: [{ file: "05-get-teaser.mp4", label: "the real /get page", aspect: "screen", at: 0, dur: 9999, x: 0, y: 0, w: 0, vx: 0, vy: 0, vw: 0 }],
  sync: [{ file: "06-sync-receipt.mp4", label: "real sync + receipt", aspect: "screen", at: 0, dur: 9999, x: 0, y: 0, w: 0, vx: 0, vy: 0, vw: 0 }],
  graph3d: [{ file: "08-vibe-map.mp4", label: "the real vibe map", aspect: "screen", at: 0, dur: 9999, x: 0, y: 0, w: 0, vx: 0, vy: 0, vw: 0 }],
  event: [{ file: "09-event-radar.mp4", label: "real check-in + radar", aspect: "screen", at: 0, dur: 9999, x: 0, y: 0, w: 0, vx: 0, vy: 0, vw: 0 }],
  find: [{ file: "10-find-my.mp4", label: "finding Aarav, for real", aspect: "portrait", at: 0, dur: 9999, x: 0, y: 0, w: 0, vx: 0, vy: 0, vw: 0 }],
  bump: [
    { file: "11-bump.mp4", mode: "inset", label: "the real bump", aspect: "portrait", at: 6, dur: 100, x: 1440, y: 260, w: 430, vx: 40, vy: 1260, vw: 360, rot: 4 },
    { file: "11b-bump-photo.mp4", label: "the real 20 s photo + perk", aspect: "portrait", at: 0, dur: 9999, x: 0, y: 0, w: 0, vx: 0, vy: 0, vw: 0 },
  ],
  pods: [{ file: "12-pod-time.mp4", label: "real phones, real pods", aspect: "screen", at: 0, dur: 9999, x: 0, y: 0, w: 0, vx: 0, vy: 0, vw: 0 }],
  stage: [{ file: "14-projector.png", image: true, label: "the projector, live", aspect: "landscape", at: 0, dur: 9999, x: 0, y: 0, w: 0, vx: 0, vy: 0, vw: 0 }],
  creator: [{ file: "15-creator.mp4", label: "the real creator side", aspect: "screen", at: 0, dur: 9999, x: 0, y: 0, w: 0, vx: 0, vy: 0, vw: 0 }],
};

export const liveFiles = () => new Set(getStaticFiles().map((f) => f.name));
/** Slots for a scene whose clip file exists in public/live/. */
export const liveFor = (sceneId: string) => {
  const have = liveFiles();
  return (LIVE[sceneId] ?? []).filter((s) => have.has(`live/${s.file}`));
};
export const hasLive = (sceneId: string) => liveFor(sceneId).length > 0;

export function LiveInset({ slot }: { slot: LiveSlot }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const w = vertical ? slot.vw : slot.w;
  const iw = w - 22;
  const ih = Math.round(iw * (slot.ratio ?? RATIO[slot.aspect]));
  const x = vertical ? slot.vx : slot.x;
  const y = vertical ? slot.vy : slot.y;
  const pop = sp(frame, fps, slot.at, { damping: 12 });
  const out = interpolate(frame, [slot.at + slot.dur - 8, slot.at + slot.dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  if (frame < slot.at || frame > slot.at + slot.dur) return null;
  const radius = slot.aspect === "screen" ? 26 : 14;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, zIndex: 95, transform: `scale(${pop * (0.9 + 0.1 * out)}) rotate(${slot.rot ?? 0}deg)`, opacity: out }}>
      <div style={{ position: "relative", background: C.white, border: `3px solid ${C.ink}`, borderRadius: radius + 8, padding: 8, boxShadow: `8px 8px 0 ${C.ink}` }}>
        <div style={{ width: iw, height: ih, borderRadius: radius, overflow: "hidden", background: C.ink }}>
          {slot.image ? (
            <Img src={staticFile(`live/${slot.file}`)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
          <Sequence from={slot.at} layout="none">
            <OffthreadVideo
              src={staticFile(`live/${slot.file}`)}
              muted
              trimBefore={Math.round((slot.trim ?? 0) * fps)}
              playbackRate={slot.speed ?? 1}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          </Sequence>
          )}
        </div>
        <div style={{ position: "absolute", left: -10, top: -16, display: "flex", alignItems: "center", gap: 7, background: C.tomato, color: C.white, border: `2.5px solid ${C.ink}`, borderRadius: 999, padding: "5px 12px", fontFamily: F.mono, fontWeight: 700, fontSize: 17, boxShadow: `3px 3px 0 ${C.ink}` }}>
          <span style={{ width: 10, height: 10, borderRadius: 5, background: C.white, opacity: frame % 30 < 18 ? 1 : 0.3 }} />
          {slot.pill ?? "LIVE · REAL PHONE"}
        </div>
        <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 18, textAlign: "center", padding: "8px 4px 2px", color: C.ink }}>{slot.label}</div>
      </div>
    </div>
  );
}

/** Real footage in the phone's place: screen recordings inside the phone frame, camera clips in a chunky frame. */
export function LiveHero({ slot, ps }: { slot: LiveSlot; ps: number }) {
  const frame = useCurrentFrame();
  const w = (PW + 26) * ps;
  const h = (PH + 26) * ps;
  const pill = (
    <div style={{ position: "absolute", left: -14, top: -18, zIndex: 99, display: "flex", alignItems: "center", gap: 8, background: C.tomato, color: C.white, border: `3px solid ${C.ink}`, borderRadius: 999, padding: "6px 14px", fontFamily: F.mono, fontWeight: 700, fontSize: 20, boxShadow: `4px 4px 0 ${C.ink}` }}>
      <span style={{ width: 12, height: 12, borderRadius: 6, background: C.white, opacity: frame % 30 < 18 ? 1 : 0.3 }} />
      {slot.pill ?? "LIVE · REAL PHONE"}
    </div>
  );
  const video = (
    <OffthreadVideo src={staticFile(`live/${slot.file}`)} muted trimBefore={Math.round((slot.trim ?? 0) * 30)} playbackRate={slot.speed ?? 1} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
  );
  if (slot.aspect === "screen") {
    return (
      <div style={{ position: "relative", width: w, height: h }}>
        <Phone scale={ps} noStatus bg={C.ink}>
          {video}
        </Phone>
        {pill}
      </div>
    );
  }
  const ratio = RATIO[slot.aspect];
  const fw = slot.aspect === "landscape" ? w * 1.9 : w;
  const fh = fw * ratio;
  return (
    <div style={{ position: "relative", width: w, height: h, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "relative", width: fw, height: fh + 44, background: C.white, border: `4px solid ${C.ink}`, borderRadius: 30, padding: 10, boxShadow: `14px 14px 0 rgba(17,17,17,0.9)`, flexShrink: 0 }}>
        <div style={{ width: "100%", height: fh - 20, borderRadius: 22, overflow: "hidden", background: C.ink }}>{video}</div>
        <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 22, textAlign: "center", paddingTop: 8 }}>{slot.label}</div>
        {pill}
      </div>
    </div>
  );
}
