import React from "react";
import { AbsoluteFill, Img, Sequence, interpolate, random, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, F } from "../theme";
import { Caption, Card, Chunky, Face, NAMES, PaperBg, Phone, Pill, Puck, SceneFrame, ScoreBadge, Sfx, Tap, TypeSfx, Who, lerp, sp, typed, useLayout } from "../ui/kit";
import { MatchCard, VibeMap } from "./s02_app";
import { hasLive } from "../live";

// ---------------------------------------------------------------- 10. bump → photo → perk
function BumpIdle({ who }: { who: Who }) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.paper, alignItems: "center", justifyContent: "center", gap: 16 }}>
      <div style={{ transform: `translateY(${Math.sin(frame / 5) * 4}px)` }}>
        <Puck size={120} mood="thinking" spin={frame * 8} />
      </div>
      <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 13 }}>LISTENING</div>
      <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 28, textAlign: "center", padding: "0 30px", lineHeight: 1.05 }}>Tap phones to vibe</div>
      <div style={{ fontFamily: F.display, fontSize: 14, color: C.greyDeep }}>{who === "ana" ? "Give Liam’s a firm little clink" : "Give Ana’s a firm little clink"}</div>
    </AbsoluteFill>
  );
}

function Connected({ me, them }: { me: Who; them: Who }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = sp(frame, fps, 0, { damping: 9 });
  return (
    <AbsoluteFill style={{ background: C.tomato, alignItems: "center", justifyContent: "center", gap: 14 }}>
      <div style={{ display: "flex", transform: `scale(${s})` }}>
        <Face who={me} size={96} />
        <div style={{ marginLeft: -20 }}>
          <Face who={them} size={96} />
        </div>
      </div>
      <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 40, color: "#fff", transform: `scale(${s})` }}>Connected!</div>
      <div style={{ fontFamily: F.display, fontWeight: 700, fontSize: 17, color: "#fff" }}>You + {NAMES[them]} · 65% vibe</div>
    </AbsoluteFill>
  );
}

function Polaroid({ at, rot = -4, scale = 1, caption = "Vibe Night · Ana + Liam" }: { at: number; rot?: number; scale?: number; caption?: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = sp(frame, fps, at, { damping: 11, stiffness: 120 });
  const dev = lerp(frame, at + 4, at + 30);
  return (
    <div style={{ transform: `translateY(${(1 - s) * -400}px) rotate(${rot + (1 - s) * 12}deg) scale(${scale})`, transformOrigin: "center", width: 300 }}>
      <div style={{ background: "#fff", border: `2px solid ${C.ink}`, padding: "14px 14px 48px", boxShadow: `6px 6px 0 ${C.ink}` }}>
        <div style={{ width: 268, height: 268, background: "#FFD9A8", position: "relative", overflow: "hidden" }}>
          <div style={{ position: "absolute", inset: 0, background: `linear-gradient(170deg, #FFB37A, ${C.sunshine})` }} />
          <div style={{ position: "absolute", left: 20, top: 46 }}>
            <Face who="ana" size={140} border={false} bg="transparent" />
          </div>
          <div style={{ position: "absolute", left: 112, top: 38 }}>
            <Face who="liam" size={150} border={false} bg="transparent" />
          </div>
          <div style={{ position: "absolute", inset: 0, background: "#f4efe4", opacity: 1 - dev }} />
        </div>
        <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 18, marginTop: 12, textAlign: "center" }}>{caption}</div>
      </div>
    </div>
  );
}

function SnapScreen() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // local timeline: 0 camera, 46 shutter, 52 polaroid, 110 perk
  const secs = Math.max(17, 20 - Math.floor(frame / 15));
  const ring = 1 - (20 - secs + (frame % 15) / 15) / 20;
  const flash = interpolate(frame, [46, 48, 60], [0, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const perk = sp(frame, fps, 108, { damping: 11 });
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      {frame < 52 ? (
        <>
          <AbsoluteFill style={{ background: `linear-gradient(170deg, #FFB37A, ${C.sunshine})` }} />
          <div style={{ position: "absolute", left: 22, top: 240 }}>
            <Face who="ana" size={210} border={false} bg="transparent" />
          </div>
          <div style={{ position: "absolute", left: 160, top: 220 }}>
            <Face who="liam" size={230} border={false} bg="transparent" />
          </div>
          <div style={{ position: "absolute", top: 70, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
            <div style={{ background: C.ink, color: C.paper, borderRadius: 999, padding: "6px 14px", fontFamily: F.display, fontWeight: 800, fontSize: 15 }}>📸 20 seconds for a pic together</div>
          </div>
          <div style={{ position: "absolute", top: 120, right: 24, width: 74, height: 74 }}>
            <svg width={74} height={74}>
              <circle cx={37} cy={37} r={32} fill={C.ink} stroke={C.paper} strokeWidth={3} />
              <circle cx={37} cy={37} r={32} fill="none" stroke={C.tomato} strokeWidth={6} strokeDasharray={`${ring * 201} 201`} transform="rotate(-90 37 37)" />
            </svg>
            <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: F.mono, fontWeight: 700, fontSize: 26, color: "#fff" }}>{secs}</div>
          </div>
          <div style={{ position: "absolute", bottom: 50, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
            <div style={{ width: 78, height: 78, borderRadius: 39, border: "5px solid #fff", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <div style={{ width: 62, height: 62, borderRadius: 31, background: "#fff", transform: `scale(${frame > 42 && frame < 50 ? 0.85 : 1})` }} />
            </div>
          </div>
          <Tap x={195} y={755} at={44} />
        </>
      ) : (
        <AbsoluteFill style={{ background: C.paper, alignItems: "center", paddingTop: 90 }}>
          <Polaroid at={52} scale={1.05} />
          <div style={{ position: "absolute", left: 18, right: 18, bottom: 40, transform: `translateY(${(1 - perk) * 300}px)` }}>
            <Card bg={C.sunshine} pad={14} radius={18}>
              <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 12 }}>🎁 MAYA UNLOCKED · VIBE NIGHT</div>
              <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 19, lineHeight: 1.12, margin: "4px 0 10px" }}>Join Maya's community on Vibe-Rater and get 20% off at her event.</div>
              <Chunky small bg={C.ink} fg={C.paper}>Open it</Chunky>
            </Card>
          </div>
        </AbsoluteFill>
      )}
      <AbsoluteFill style={{ background: "#fff", opacity: flash }} />
    </AbsoluteFill>
  );
}

export function Bump() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const W = vertical ? 1080 : 1920;
  const H = vertical ? 1920 : 1080;
  // 0-70: two phones approach + clink at 46; 70-110 connected; 110+: single phone photo flow
  const CLINK = 46;
  const approach = interpolate(frame, [6, CLINK - 4, CLINK, CLINK + 6, CLINK + 14], [0, 0.94, 1, 0.9, 0.92], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => t * t * (3 - 2 * t) });
  const split = lerp(frame, 104, 122);
  const ps = vertical ? 1.0 : 0.72;
  const phoneW = 416 * ps;
  const gapFar = vertical ? 300 : 520;
  const off = (1 - approach) * gapFar + 8;
  const shake = frame >= CLINK && frame < CLINK + 10 ? Math.sin(frame * 3) * (CLINK + 10 - frame) * 1.6 : 0;
  const shock = interpolate(frame, [CLINK, CLINK + 22], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const cy = vertical ? 1180 : 640;
  const capA = (
    <Caption key="a" step="11" kicker="The bump · IRL connection" lines={vertical ? [["Can", "I", "get", "your"], [{ hi: "Vibe-Rater?" }]] : [["Can", "I", "get", "your", { hi: "Vibe-Rater?" }]]} at={2} align="center" width={vertical ? 940 : 1600} size={vertical ? 76 : 84} />
  );
  const capB = (
    <Caption key="b" step="11" kicker="Bump photo · creator perk" lines={[["Snap", "it."], ["The", "creator"], [{ hi: "pays", c: C.sunshine }, "off."]]} sub="The pic becomes the edge in the graph, and Maya’s perk unlocks for both of them." at={4} />
  );
  return (
    <AbsoluteFill>
      <Sequence durationInFrames={112}>
        <PaperBg tint={frame >= CLINK && frame < CLINK + 4 ? C.sunshine : undefined} />
        <div style={{ position: "absolute", left: 0, right: 0, top: vertical ? 120 : 60, display: "flex", justifyContent: "center" }}>{capA}</div>
        {frame >= CLINK ? (
          <>
            {[0, 1, 2].map((k) => {
              const t = Math.max(0, shock - k * 0.12);
              return <div key={k} style={{ position: "absolute", left: W / 2 - 60, top: cy + 130 - 60, width: 120, height: 120, borderRadius: "50%", border: `${6 - k * 1.5}px solid ${k === 1 ? C.sunshine : C.tomato}`, transform: `scale(${1 + t * 7})`, opacity: (1 - t) * 0.9 }} />;
            })}
            {[...Array(12)].map((_, k) => {
              const a = (k / 12) * Math.PI * 2;
              const d = 80 + shock * 260;
              return <div key={`p${k}`} style={{ position: "absolute", left: W / 2 + Math.cos(a) * d - 8, top: cy + 130 + Math.sin(a) * d - 8, width: 16, height: 16, borderRadius: 4, background: [C.tomato, C.sunshine, C.mint][k % 3], border: `2px solid ${C.ink}`, transform: `rotate(${k * 30 + shock * 200}deg)`, opacity: 1 - shock }} />;
            })}
          </>
        ) : null}
        <div style={{ position: "absolute", left: W / 2 - phoneW - off, top: cy - (870 * ps) / 2 + shake, transform: `rotate(${8 - approach * 8}deg) translateX(${-split * 600}px)` }}>
          <Phone scale={ps}>{frame < CLINK + 4 ? <BumpIdle who="ana" /> : <Connected me="ana" them="liam" />}</Phone>
        </div>
        <div style={{ position: "absolute", left: W / 2 + off, top: cy - (870 * ps) / 2 - shake, transform: `rotate(${-8 + approach * 8}deg) translateX(${split * 600}px)` }}>
          <Phone scale={ps}>{frame < CLINK + 4 ? <BumpIdle who="liam" /> : <Connected me="liam" them="ana" />}</Phone>
        </div>
        <Sfx at={CLINK - 1} src="clink" volume={0.9} />
        <Sfx at={CLINK} src="thud" volume={0.8} />
        <Sfx at={CLINK + 4} src="chime" volume={0.6} />
        <Sfx at={CLINK + 8} src="sparkle" volume={0.4} />
        <Sfx at={8} src="whoosh" volume={0.35} />
      </Sequence>
      <Sequence from={112}>
        <SceneFrame
          side="right"
          blob={C.mint}
          caption={capB}
          phone={
            <Phone>
              <SnapScreen />
            </Phone>
          }
        />
        <Sfx at={44} src="tick" volume={0.6} />
        <Sfx at={46} src="shutter" volume={0.9} />
        <Sfx at={52} src="whoosh" volume={0.4} />
        <Sfx at={108} src="sparkle" volume={0.5} />
        <Sfx at={110} src="chime" volume={0.5} />
      </Sequence>
    </AbsoluteFill>
  );
}

// ---------------------------------------------------------------- 11. Pod time
const PODS = [
  { c: C.mint, name: "🟢 Green pod", topic: "run club & film" },
  { c: C.sunshine, name: "🟡 Yellow pod", topic: "Fred again.. & house" },
  { c: C.blue, name: "🔵 Blue pod", topic: "AI & side projects" },
];

export function Pods() {
  if (hasLive("pods")) return <PodsLive />;
  return <PodsMock />;
}

function PodsLive() {
  return (
    <>
      <SceneFrame
        side="right"
        blob={C.mint}
        caption={<Caption step="12" kicker="Vibe Pods · Pod time" lines={[["The", "room"], ["splits", "into"], [{ hi: "pods.", c: C.mint }]]} sub="The creator taps Pod time. Everyone's phone flashes their pod colour, so you find your group across the room." at={4} />}
        phone={null}
      />
      <Sfx at={40} src="tick" volume={0.6} />
      <Sfx at={95} src="chime" volume={0.55} />
      <Sfx at={97} src="buzz" volume={0.35} />
    </>
  );
}

function PodsMock() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const W = vertical ? 1080 : 1920;
  const TAP = 34;
  const cols = vertical ? 3 : 6;
  const rows = vertical ? 3 : 2;
  const ps = vertical ? 0.46 : 0.42;
  const pw = 416 * ps;
  const ph = 870 * ps;
  const gx = vertical ? 50 : 40;
  const gy = vertical ? 50 : 30;
  const gridW = cols * pw + (cols - 1) * gx;
  const startX = (W - gridW) / 2;
  const startY = vertical ? 400 : 236;
  const creator = sp(frame, fps, 4, { damping: 13 });
  const creatorOut = lerp(frame, TAP + 8, TAP + 20);
  const hold = frame > 110;
  return (
    <AbsoluteFill>
      <PaperBg />
      <div style={{ position: "absolute", left: 0, right: 0, top: vertical ? 120 : 56, display: "flex", justifyContent: "center" }}>
        <Caption step="12" kicker="Vibe Pods · Pod time" lines={vertical ? [["The", "room", "splits", "into"], [{ hi: "pods.", c: C.mint }]] : [["The", "room", "splits", "into", { hi: "pods.", c: C.mint }]]} align="center" width={vertical ? 940 : 1500} size={vertical ? 72 : 72} at={2} />
      </div>
      {[...Array(cols * rows)].map((_, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const pod = PODS[(i * 7 + row) % 3];
        const lit = frame > TAP + 6 + i * 2;
        const s = sp(frame, fps, 6 + i * 1.5, { damping: 14 });
        const wave = hold ? Math.sin((frame + i * 9) / 6) * 8 : 0;
        const who: Who[] = ["ana", "liam", "emma", "josh", "jules", "ben", "sarah", "maya"];
        return (
          <div key={i} style={{ position: "absolute", left: startX + col * (pw + gx), top: startY + row * (ph + gy) + wave, transform: `scale(${s}) rotate(${hold ? Math.sin((frame + i * 13) / 9) * 4 : 0}deg)` }}>
            <Phone scale={ps} bg={lit ? pod.c : C.paper} noStatus>
              <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 14 }}>
                {lit ? (
                  <>
                    <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 58, color: pod.c === C.blue ? "#fff" : C.ink, textAlign: "center", lineHeight: 1 }}>{pod.name}</div>
                    <div style={{ fontFamily: F.display, fontWeight: 700, fontSize: 34, color: pod.c === C.blue ? "#fff" : C.ink, textAlign: "center", padding: "0 20px" }}>{pod.topic}</div>
                  </>
                ) : (
                  <Face who={who[i % who.length]} size={140} />
                )}
              </AbsoluteFill>
            </Phone>
          </div>
        );
      })}
      {/* creator taps Pod time */}
      {frame < TAP + 22 ? (
        <div style={{ position: "absolute", left: W / 2 - 200, top: vertical ? 1240 : 620, transform: `scale(${creator * (1 - creatorOut * 0.4)}) rotate(-3deg)`, opacity: 1 - creatorOut, zIndex: 50 }}>
          <Card pad={16} radius={22} style={{ width: 400 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
              <Face who="maya" size={44} />
              <div>
                <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 12 }}>VIBE NIGHT · LIVE</div>
                <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 18 }}>42 here · 18 📸 · 18 perks</div>
              </div>
            </div>
            <div style={{ position: "relative" }}>
              <Chunky bg={C.sunshine} fg={C.ink} pressAt={TAP}>
                🎨 Pod time!
              </Chunky>
              <Tap x={190} y={30} at={TAP} />
            </div>
          </Card>
        </div>
      ) : null}
      <Sfx at={TAP} src="tick" volume={0.7} />
      {[...Array(6)].map((_, k) => (
        <Sfx key={k} at={TAP + 6 + k * 4} src="pop" volume={0.3} />
      ))}
      <Sfx at={TAP + 10} src="chime" volume={0.55} />
      <Sfx at={TAP + 12} src="buzz" volume={0.35} />
    </AbsoluteFill>
  );
}

// ---------------------------------------------------------------- 12. vouch → YES → unblur
function VouchScreen() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const UNBLUR = 150;
  const asked = frame > 44;
  const blur = interpolate(frame, [UNBLUR, UNBLUR + 14], [7, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const cele = sp(frame, fps, UNBLUR + 6, { damping: 9 });
  return (
    <AbsoluteFill style={{ background: C.paper, padding: "64px 16px 0", display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 26, letterSpacing: -0.6 }}>Through your people</div>
      <Card pad={14} radius={20}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Face who="emma" size={66} blur={blur} />
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 22, letterSpacing: frame > UNBLUR + 4 ? 0 : 2 }}>{frame > UNBLUR + 4 ? "Emma" : "•••••"}</div>
              <div style={{ fontFamily: F.display, fontSize: 13, color: C.greyDeep }}>via Sarah · 📸 warm intro</div>
            </div>
            <ScoreBadge score={81} size={54} />
          </div>
          <div style={{ fontFamily: F.display, fontSize: 14, background: C.paperDeep, borderRadius: 12, padding: "8px 10px" }}>
            You both love <b>Aftersun</b>, <b>Past Lives</b> and <b>Parkdale Roadrunners</b>
          </div>
          {frame < UNBLUR + 4 ? (
            <Chunky pressAt={40} bg={asked ? C.paperDeep : C.tomato} fg={asked ? C.ink : C.white}>
              {asked ? "⏳ Waiting on Sarah…" : "Ask Sarah to vouch"}
            </Chunky>
          ) : (
            <Chunky bg={C.mint}>✓ Intro sent by text</Chunky>
          )}
        </div>
      </Card>
      <Tap x={195} y={330} at={40} />
      {frame <= UNBLUR + 4 ? (
        <>
          <MatchCard score={72} via="Liam" why="Fred again.. · Kaytranada · run club" who="jules" at={-20} />
          <MatchCard score={58} via="Maya" why="Into indie film like you" who="josh" at={-20} />
        </>
      ) : null}
      {frame > UNBLUR + 4 ? (
        <div style={{ transform: `scale(${cele}) rotate(-3deg)`, marginTop: 10 }}>
          <Card bg={C.sunshine} pad={14} radius={18}>
            <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 11 }}>YOUR OPENER</div>
            <div style={{ fontFamily: F.display, fontWeight: 600, fontSize: 15, lineHeight: 1.3 }}>“Ana, meet Emma. You both rewatch Aftersun and run with Parkdale Roadrunners. Sunday long run, then a film?”</div>
          </Card>
        </div>
      ) : null}
      {frame > UNBLUR + 4 ? (
        <AbsoluteFill style={{ pointerEvents: "none" }}>
          {[...Array(26)].map((_, k) => {
            const t = (frame - UNBLUR - 4) / 40;
            const x = 195 + (random(`x${k}`) - 0.5) * 380 * Math.min(1, t * 2);
            const y = 300 - 260 * Math.min(1, t * 2) + 600 * t * t + random(`y${k}`) * 80;
            return <div key={k} style={{ position: "absolute", left: x, top: y, width: 10, height: 14, background: [C.tomato, C.sunshine, C.mint, C.ink][k % 4], transform: `rotate(${k * 47 + frame * 12}deg)`, opacity: Math.max(0, 1 - t * 0.8) }} />;
          })}
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
}

function SarahScreen() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const yes = typed("YES 7", frame, 108, 10);
  const sent = frame >= 140;
  const b1 = sp(frame, fps, 62, { damping: 14 });
  const b2 = sp(frame, fps, sent ? 140 : 9999, { damping: 14 });
  return (
    <AbsoluteFill style={{ background: "#fff" }}>
      <div style={{ position: "absolute", top: 50, left: 0, right: 0, height: 92, borderBottom: "1px solid #eee", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, background: "#F7F7F7" }}>
        <div style={{ width: 44, height: 44, borderRadius: 22, background: C.sunshine, border: `2px solid ${C.ink}`, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
          <Puck size={40} />
        </div>
        <div style={{ fontFamily: "-apple-system, system-ui", fontSize: 12 }}>Vibe-Rater ›</div>
      </div>
      <div style={{ position: "absolute", top: 160, left: 12, right: 12, display: "flex", flexDirection: "column", gap: 8 }}>
        {frame >= 62 ? (
          <div style={{ alignSelf: "flex-start", maxWidth: 330, background: C.bubbleGrey, borderRadius: 24, padding: "12px 16px", fontFamily: "-apple-system, system-ui", fontSize: 23, lineHeight: 1.28, transform: `scale(${b1})`, transformOrigin: "left bottom" }}>
            Ana (you met at Vibe Night 📸) wants an intro to Emma. You’d be vouching for an 81% vibe. Reply YES 7 / NO 7
          </div>
        ) : null}
        {sent ? (
          <div style={{ alignSelf: "flex-end", background: C.imsg, color: "#fff", borderRadius: 24, padding: "10px 20px", fontFamily: "-apple-system, system-ui", fontSize: 28, fontWeight: 700, transform: `scale(${b2})`, transformOrigin: "right bottom" }}>YES 7</div>
        ) : null}
      </div>
      <div style={{ position: "absolute", bottom: 28, left: 12, right: 12, height: 50, borderRadius: 25, border: "1.5px solid #bbb", display: "flex", alignItems: "center", padding: "0 18px", fontFamily: "-apple-system, system-ui", fontSize: 24, color: !sent && yes ? "#111" : "#aaa" }}>
        {!sent && yes ? yes : "iMessage"}
      </div>
    </AbsoluteFill>
  );
}

export function Vouch() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const sarah = sp(frame, fps, 50, { damping: 14 });
  const UNBLUR = 150;
  const cap =
    frame < UNBLUR ? (
      <Caption key="a" step="13" kicker="Vouch · warm intro" lines={[["Ask", "a", "friend"], ["to", { hi: "vouch." }]]} sub="Sarah gets a text. She replies YES." at={4} />
    ) : (
      <Caption key="b" step="13" kicker="Unblurred · group intro" lines={[["It’s", "a"], [{ hi: "vibe!", c: C.sunshine }]]} sub="Both get the intro by text, with an opener written from what they actually share." at={UNBLUR + 8} />
    );
  return (
    <>
      <SceneFrame
        side="left"
        blob={frame < UNBLUR ? C.sunshine : C.tomato}
        caption={cap}
        phoneShift={vertical ? -140 : 0}
        phone={
          <Phone>
            <VouchScreen />
          </Phone>
        }
        extra={
          !hasLive("vouch") && frame > 46 && frame < UNBLUR + 14 ? (
            <div
              style={{
                position: "absolute",
                left: vertical ? 620 : 740,
                top: vertical ? 1120 : 250,
                transform: `translateY(${(1 - sarah) * 500 + lerp(frame, UNBLUR - 2, UNBLUR + 12) * 900}px) rotate(${5 + (1 - sarah) * 10}deg)`,
                zIndex: 40,
              }}
            >
              <Phone scale={vertical ? 0.75 : 0.7}>
                <SarahScreen />
              </Phone>
              <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 22, textAlign: "center", marginTop: 10 }}>Sarah’s phone</div>
            </div>
          ) : null
        }
      />
      <Sfx at={40} src="tick" volume={0.7} />
      <Sfx at={44} src="send" volume={0.5} />
      <Sfx at={62} src="ding" volume={0.5} />
      <TypeSfx at={108} chars={5} cps={10} every={1} />
      <Sfx at={140} src="send" volume={0.55} />
      <Sfx at={UNBLUR} src="sparkle" volume={0.6} />
      <Sfx at={UNBLUR + 2} src="chime" volume={0.6} />
    </>
  );
}

// ---------------------------------------------------------------- 13. the projector (/stage)
const TICKER = [
  "📸 Photo bump: Ana + Liam at Vibe Night",
  "✨ Sarah vouched: Ana ↔ Emma · 81% vibe",
  "🎨 Pod time! 🟢 Green · 🟡 Yellow · 🔵 Blue",
  "🎟️ 42 checked in at Vibe Night",
  "🎁 Maya’s perk unlocked ×18",
];

function StageNode({ x, y, who, r, at, label, hot }: { x: number; y: number; who: Who; r: number; at: number; label?: string; hot?: boolean }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = sp(frame, fps, at, { damping: 10 });
  return (
    <div style={{ position: "absolute", left: x - r, top: y - r, transform: `scale(${s})`, display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ borderRadius: "50%", boxShadow: hot ? `0 0 0 6px ${C.sunshine}` : undefined }}>
        <Face who={who} size={r * 2} />
      </div>
      {label ? <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 18, marginTop: 4, background: C.paper, padding: "0 6px", borderRadius: 6 }}>{label}</div> : null}
    </div>
  );
}

export function StageScene() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const zoom = interpolate(frame, [0, 195], [1.04, 0.98]);
  const nodes: { x: number; y: number; who: Who; r: number; label?: string; hot?: boolean }[] = [
    { x: 960, y: 420, who: "maya", r: 46, label: "Maya ★" },
    { x: 720, y: 330, who: "ana", r: 32, label: "Ana", hot: true },
    { x: 760, y: 560, who: "liam", r: 30, label: "Liam", hot: true },
    { x: 1200, y: 300, who: "sarah", r: 30, label: "Sarah" },
    { x: 1260, y: 540, who: "emma", r: 30, label: "Emma", hot: true },
    { x: 560, y: 460, who: "josh", r: 24 },
    { x: 1420, y: 420, who: "jules", r: 24 },
    { x: 1060, y: 640, who: "ben", r: 24 },
  ];
  const links: [number, number, number][] = [
    [0, 1, 10], [0, 3, 14], [0, 5, 18], [0, 6, 20], [0, 7, 22], [3, 4, 26], [1, 2, 60], [1, 4, 100], [5, 2, 30], [6, 4, 34],
  ];
  const tickerX = -((frame * 4) % 2400);
  const photoPop = sp(frame, fps, 54, { damping: 11 });
  const stage = (
    <AbsoluteFill style={{ background: C.paper, transform: `scale(${zoom})` }}>
      {/* header */}
      <div style={{ position: "absolute", top: 30, left: 50, right: 50, display: "flex", alignItems: "center", gap: 22 }}>
        <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 58, letterSpacing: -3 }}>
          Vibe-<span style={{ color: C.tomato }}>Rater</span>
        </div>
        <Pill bg={C.ink} fg={C.paper} style={{ fontSize: 20, padding: "6px 16px", boxShadow: `4px 4px 0 ${C.ink}` }}>
          <span style={{ width: 12, height: 12, borderRadius: 6, background: C.tomato, opacity: frame % 24 < 12 ? 1 : 0.2 }} /> LIVE
        </Pill>
        <Pill bg={C.sunshine} style={{ fontSize: 20, padding: "6px 16px", boxShadow: `4px 4px 0 ${C.ink}` }}>
          Vibe Night
        </Pill>
        <div style={{ marginLeft: "auto", display: "flex", gap: 18 }}>
          {[
            ["here", 42],
            ["bumps", 31 + Math.floor(lerp(frame, 40, 60))],
            ["intros", 12 + Math.floor(lerp(frame, 96, 110))],
          ].map(([k, v]) => (
            <div key={k as string} style={{ border: `2px solid ${C.ink}`, borderRadius: 16, boxShadow: `4px 4px 0 ${C.ink}`, background: "#fff", padding: "6px 16px", textAlign: "center" }}>
              <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 30 }}>{v as number}</div>
              <div style={{ fontFamily: F.mono, fontSize: 13, textTransform: "uppercase" }}>{k as string}</div>
            </div>
          ))}
        </div>
      </div>
      {/* graph */}
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>
        {links.map(([a, b, at], i) => {
          const g = lerp(frame, at, at + 16);
          const A = nodes[a], B = nodes[b];
          const isNew = at >= 60;
          return <line key={i} x1={A.x} y1={A.y} x2={A.x + (B.x - A.x) * g} y2={A.y + (B.y - A.y) * g} stroke={isNew ? C.tomato : C.ink} strokeWidth={isNew ? 6 : 3} strokeOpacity={isNew ? 1 : 0.35} />;
        })}
      </svg>
      {nodes.map((n, i) => (
        <StageNode key={i} {...n} at={4 + i * 3} />
      ))}
      {/* background mini graph for depth */}
      <div style={{ position: "absolute", left: 1500, top: 140, opacity: 0.5 }}>
        <VibeMap width={380} height={300} frame={frame} labels={false} grow={1} />
      </div>
      <div style={{ position: "absolute", left: 40, top: 140, opacity: 0.35, transform: "scaleX(-1)" }}>
        <VibeMap width={380} height={300} frame={frame + 80} labels={false} grow={1} />
      </div>
      {/* unblur flourish */}
      {frame > 100 ? (
        <div style={{ position: "absolute", left: 1010, top: 640, transform: `scale(${sp(frame, fps, 100, { damping: 9 })}) rotate(-4deg)` }}>
          <Card bg={C.tomato} pad={0} radius={18}>
            <div style={{ padding: "10px 18px", fontFamily: F.display, fontWeight: 800, fontSize: 30, color: "#fff" }}>✨ Ana ↔ Emma · It’s a vibe!</div>
          </Card>
        </div>
      ) : null}
      {/* polaroid wall */}
      <div style={{ position: "absolute", left: 50, right: 50, bottom: 96, display: "flex", gap: 22, alignItems: "flex-end" }}>
        {(["ana", "sarah", "josh", "jules", "ben", "emma", "liam", "maya"] as Who[]).map((w, i) => {
          const first = i === 0;
          const s = first ? photoPop : 1;
          const pair: Who = (["liam", "maya", "ben", "emma", "sarah", "jules", "josh", "ana"] as Who[])[i];
          return (
            <div key={i} style={{ transform: `rotate(${(i % 2 ? 3 : -3) + (first ? (1 - s) * 20 : 0)}deg) scale(${first ? 0.6 + 0.4 * s : 1}) translateY(${first ? (1 - s) * -200 : 0}px)`, opacity: first ? Math.min(1, s * 2) : 1 }}>
              <div style={{ background: "#fff", border: `2px solid ${C.ink}`, padding: "8px 8px 22px", boxShadow: `4px 4px 0 ${C.ink}` }}>
                <div style={{ width: 150, height: 110, background: [C.sunshine, "#FFB37A", "#9EC9FF", "#B9E4C9"][i % 4], position: "relative", overflow: "hidden" }}>
                  <div style={{ position: "absolute", left: 14, top: 18 }}>
                    <Face who={w} size={80} border={false} bg="transparent" />
                  </div>
                  <div style={{ position: "absolute", left: 60, top: 14 }}>
                    <Face who={pair} size={86} border={false} bg="transparent" />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {/* ticker */}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 64, background: C.ink, overflow: "hidden" }}>
        <div style={{ position: "absolute", left: tickerX + 40, top: 14, display: "flex", gap: 70, whiteSpace: "nowrap" }}>
          {[...TICKER, ...TICKER, ...TICKER].map((t, i) => (
            <div key={i} style={{ fontFamily: F.display, fontWeight: 800, fontSize: 28, color: i % 2 ? C.sunshine : C.paper }}>
              {t}
            </div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
  // the real /stage page (headless-Chrome screenshot from production) replaces the mock when present
  const realZoom = interpolate(frame, [0, 135], [1, 1.1], { extrapolateRight: "clamp" });
  const shown = hasLive("stage") ? (
    <AbsoluteFill style={{ background: C.paper, overflow: "hidden" }}>
      <Img src={staticFile("live/14-projector.png")} style={{ width: 1920, height: 1080, transform: `scale(${realZoom})`, transformOrigin: "30% 55%" }} />
      <div style={{ position: "absolute", right: 40, bottom: 230, display: "flex", alignItems: "center", gap: 10, background: C.tomato, color: C.white, border: `3px solid ${C.ink}`, borderRadius: 999, padding: "8px 18px", fontFamily: F.mono, fontWeight: 700, fontSize: 26, boxShadow: `5px 5px 0 ${C.ink}` }}>
        <span style={{ width: 14, height: 14, borderRadius: 7, background: C.white, opacity: frame % 30 < 18 ? 1 : 0.3 }} />
        LIVE · REAL PROJECTOR
      </div>
    </AbsoluteFill>
  ) : (
    stage
  );
  if (!vertical) {
    return (
      <AbsoluteFill style={{ background: C.ink }}>
        {/* the projector screen with a tag */}
        <AbsoluteFill style={{ padding: 0 }}>{shown}</AbsoluteFill>
        <div style={{ position: "absolute", left: 60, top: 150, transform: `scale(${sp(frame, fps, 8, { damping: 12 })}) rotate(-3deg)`, zIndex: 20 }}>
          <Card bg={C.white} pad={0} radius={18}>
            <div style={{ padding: "10px 18px", display: "flex", gap: 12, alignItems: "center" }}>
              <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 22, background: C.ink, color: C.paper, borderRadius: 999, padding: "4px 12px" }}>14</div>
              <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 30 }}>The projector · live on /stage</div>
            </div>
          </Card>
        </div>
        <Sfx at={54} src="shutter" volume={0.6} />
        <Sfx at={60} src="whoosh" volume={0.35} />
        <Sfx at={100} src="sparkle" volume={0.45} />
      </AbsoluteFill>
    );
  }
  // vertical: show the 16:9 stage scaled into the middle of a portrait frame
  return (
    <AbsoluteFill>
      <PaperBg />
      <div style={{ position: "absolute", left: 70, top: 140 }}>
        <Caption step="14" kicker="The projector · /stage" lines={[["The", "room,", "live"], ["on", { hi: "the", c: C.sunshine }, { hi: "wall.", c: C.sunshine }]]} sub="Live graph, ticker and a polaroid wall of every bump photo." at={4} />
      </div>
      <div style={{ position: "absolute", left: 40, top: 900, width: 1920, height: 1080, transform: "scale(0.5208)", transformOrigin: "top left", border: `6px solid ${C.ink}`, borderRadius: 24, overflow: "hidden", boxShadow: `14px 14px 0 ${C.ink}` }}>
        {shown}
      </div>
      <Sfx at={54} src="shutter" volume={0.6} />
      <Sfx at={100} src="sparkle" volume={0.45} />
    </AbsoluteFill>
  );
}

// ---------------------------------------------------------------- 14. creator side
const DNA = [
  { k: "Indie film", v: 64 },
  { k: "Live music", v: 58 },
  { k: "Running", v: 41 },
  { k: "House / electronic", v: 37 },
  { k: "AI & coding", v: 22 },
];

function CreatorScreen() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scroll = lerp(frame, 86, 118) * 330;
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      <div style={{ position: "absolute", top: 60, left: 16, right: 16, display: "flex", flexDirection: "column", gap: 12, transform: `translateY(${-scroll}px)` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Face who="maya" size={46} />
          <div>
            <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 11 }}>CREATOR MODE</div>
            <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 24, lineHeight: 1 }}>Hey Maya</div>
          </div>
          <div style={{ marginLeft: "auto", textAlign: "right" }}>
            <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 24 }}>{Math.round(lerp(frame, 4, 30) * 128)}</div>
            <div style={{ fontFamily: F.display, fontSize: 11 }}>fans in your crew</div>
          </div>
        </div>
        <Card pad={12} radius={18}>
          <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 17, marginBottom: 8 }}>Vibe Night · last night</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
            {[
              ["42", "here"],
              ["61", "going"],
              ["18", "📸"],
              ["18", "perks"],
            ].map(([v, k]) => (
              <div key={k} style={{ border: `2px solid ${C.ink}`, borderRadius: 12, padding: "6px 0", textAlign: "center", background: k === "perks" ? C.sunshine : "#fff" }}>
                <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 20 }}>{v}</div>
                <div style={{ fontFamily: F.display, fontSize: 11 }}>{k}</div>
              </div>
            ))}
          </div>
        </Card>
        <Card pad={12} radius={18}>
          <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 17, marginBottom: 8 }}>Audience DNA 🧬</div>
          {DNA.map((d, i) => {
            const w = lerp(frame, 30 + i * 6, 54 + i * 6) * d.v;
            return (
              <div key={d.k} style={{ marginBottom: 7 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontFamily: F.display, fontWeight: 700, fontSize: 13 }}>
                  <span>{d.k}</span>
                  <span style={{ fontFamily: F.mono }}>{Math.round(w)}%</span>
                </div>
                <div style={{ height: 12, border: `2px solid ${C.ink}`, borderRadius: 8, background: "#fff", overflow: "hidden" }}>
                  <div style={{ width: `${w}%`, height: "100%", background: i === 0 ? C.tomato : i < 3 ? C.sunshine : C.grey }} />
                </div>
              </div>
            );
          })}
        </Card>
        <Card pad={12} radius={18} bg={C.white}>
          <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 17, marginBottom: 8 }}>Launch next on Stan</div>
          {["🎬 Film club membership", "🏃 Run + rewatch weekend pass", "🎧 Live-set listening night"].map((t, i) => (
            <div key={t} style={{ border: `2px solid ${C.ink}`, borderRadius: 12, padding: "8px 10px", marginBottom: 6, fontFamily: F.display, fontWeight: 700, fontSize: 14, background: i === 0 ? C.sunshine : "#fff", transform: `scale(${sp(frame, fps, 60 + i * 6, { damping: 12 })})` }}>
              {t}
            </div>
          ))}
        </Card>
        <Card pad={12} radius={18}>
          <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 17, marginBottom: 8 }}>🤖 Ideas for Stanley</div>
          {[
            ["Carousel", "“5 films my crew can’t stop rewatching”"],
            ["Reel", "“POV: your run club has a soundtrack”"],
          ].map(([f, h]) => (
            <div key={h} style={{ border: `2px solid ${C.ink}`, borderRadius: 12, padding: "8px 10px", marginBottom: 6 }}>
              <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 11, color: C.tomato }}>{f.toUpperCase()}</div>
              <div style={{ fontFamily: F.display, fontWeight: 700, fontSize: 14 }}>{h}</div>
            </div>
          ))}
        </Card>
      </div>
    </AbsoluteFill>
  );
}

export function Creator() {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  return (
    <>
      <SceneFrame
        side="right"
        blob={C.sunshine}
        caption={<Caption step="15" kicker="Audience DNA · Stanley" lines={[["Know", "your"], [{ hi: "crew." }]]} sub="Vibe Lure stats, Audience DNA, what to launch next on Stan, and content ideas for Stanley." at={4} />}
        phone={
          <Phone>
            <CreatorScreen />
          </Phone>
        }
        extra={
          !vertical ? (
            <>
              <StickerAt at={70} x={150} y={830} text="Aggregates only · slices under 3 fans hidden" />
            </>
          ) : null
        }
      />
      {[30, 36, 42, 48, 54].map((a) => (
        <Sfx key={a} at={a} src="tick" volume={0.35} />
      ))}
      <Sfx at={60} src="pop" volume={0.4} />
      <Sfx at={66} src="pop" volume={0.4} />
      <Sfx at={72} src="pop" volume={0.4} />
      <Sfx at={86} src="whoosh" volume={0.35} />
    </>
  );
}

function StickerAt({ at, x, y, text }: { at: number; x: number; y: number; text: string }) {
  const frame = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: x, top: y, opacity: lerp(frame, at, at + 12), fontFamily: F.mono, fontSize: 22, color: C.greyDeep }}>{text}</div>
  );
}

// ---------------------------------------------------------------- 15. outro
export function Outro() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const logo = sp(frame, fps, 30, { damping: 10, stiffness: 120 });
  const puck = sp(frame, fps, 6, { damping: 9 });
  const fadeOut = lerp(frame, 163, 180);
  const faces: Who[] = ["ana", "liam", "sarah", "emma", "maya", "josh", "jules", "ben"];
  return (
    <AbsoluteFill>
      <PaperBg />
      {/* orbiting crew */}
      {faces.map((w, i) => {
        const a = (i / faces.length) * Math.PI * 2 + frame / 70;
        const s = sp(frame, fps, 4 + i * 3, { damping: 11 });
        const cx = (vertical ? 540 : 960) + Math.cos(a) * (vertical ? 430 : 820);
        const cy = (vertical ? 860 : 540) + Math.sin(a) * (vertical ? 780 : 460);
        return (
          <div key={w} style={{ position: "absolute", left: cx - 44, top: cy - 44, transform: `scale(${s})`, opacity: 1 - fadeOut }}>
            <Face who={w} size={88} />
          </div>
        );
      })}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column", gap: vertical ? 26 : 18, opacity: 1 - fadeOut, paddingBottom: vertical ? 220 : 40 }}>
        <div style={{ transform: `scale(${puck}) translateY(${Math.sin(frame / 7) * 6}px)` }}>
          <Puck size={vertical ? 190 : 150} mood="cheer" />
        </div>
        <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: vertical ? 150 : 190, letterSpacing: -8, lineHeight: 0.9, transform: `scale(${logo})` }}>
          Vibe-<span style={{ color: C.tomato }}>Rater</span>
        </div>
        <div style={{ opacity: lerp(frame, 46, 60), transform: `translateY(${(1 - lerp(frame, 46, 60)) * 20}px)` }}>
          <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: vertical ? 64 : 64, letterSpacing: -2, background: C.sunshine, border: `3px solid ${C.ink}`, boxShadow: `6px 6px 0 ${C.ink}`, borderRadius: 18, padding: "4px 24px" }}>Bring your crew IRL.</div>
        </div>
        <div style={{ display: "flex", gap: 16, marginTop: 14, opacity: lerp(frame, 64, 76), flexWrap: "wrap", justifyContent: "center", maxWidth: vertical ? 900 : 1600 }}>
          <Pill bg={C.ink} fg={C.paper} style={{ fontSize: 26, padding: "8px 20px" }}>
            Built for Stan · HackAI Toronto
          </Pill>
          <Pill bg={C.white} style={{ fontSize: 26, padding: "8px 20px" }}>
            🔒 Matching runs on 48 numbers, not your feeds
          </Pill>
        </div>
        <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: vertical ? 38 : 36, marginTop: 18, opacity: lerp(frame, 78, 90) }}>viberater-three.vercel.app</div>
      </AbsoluteFill>
      <Sfx at={6} src="boop" volume={0.6} />
      <Sfx at={30} src="pop" volume={0.6} />
      <Sfx at={32} src="sparkle" volume={0.45} />
    </AbsoluteFill>
  );
}
