import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { C, F } from "../theme";
import { Caption, Card, Chunky, Face, Phone, Pill, SceneFrame, ScoreBadge, Sfx, Sticker, Tap, lerp, sp, useLayout } from "../ui/kit";

// ---------------------------------------------------------------- 15. brands + UGC
// A brand looks up tech creator Jules's Vibe-Rater (shared with their OK): they post tech, but their vibe
// says she cooks every evening. A cook × tech brief is more authentic, so both sides win.

function Chip({ label, at, hot }: { label: string; at: number; hot?: boolean }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = sp(frame, fps, at, { damping: 10 });
  return (
    <div style={{ transform: `scale(${s})`, display: "inline-block" }}>
      <Pill bg={hot ? C.tomato : C.paperDeep} fg={hot ? "#fff" : C.ink} style={{ fontSize: 15, padding: "6px 11px" }}>
        {label}
      </Pill>
    </div>
  );
}

function BrandScreen() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const brief = sp(frame, fps, 80, { damping: 13 });
  const deal = sp(frame, fps, 144, { damping: 10 });
  const scroll = 0;
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      <div style={{ position: "absolute", top: 62, left: 16, right: 16, display: "flex", flexDirection: "column", gap: 14, transform: `translateY(${-scroll}px)` }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 11 }}>BRAND VIEW · SIMMER LABS</div>
          <Pill style={{ fontSize: 11, padding: "3px 8px" }}>🔒 shared by Jules</Pill>
        </div>
        <Card pad={12} radius={18}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <Face who="jules" size={54} />
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 26 }}>Jules</div>
              <div style={{ fontFamily: F.display, fontSize: 15, color: C.greyDeep }}>Tech creator · 84k followers</div>
            </div>
          </div>
        </Card>
        <Card pad={12} radius={18}>
          <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 16, marginBottom: 8 }}>What she posts</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <Chip label="💻 AI tools" at={14} />
            <Chip label="📱 Gadgets" at={18} />
            <Chip label="⌨️ Coding" at={22} />
          </div>
          <div style={{ height: 2, background: C.ink, opacity: 0.12, margin: "12px 0 10px" }} />
          <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 16, marginBottom: 8 }}>
            Her vibe off-camera <span style={{ fontFamily: F.mono, fontSize: 11, color: C.tomato }}>VIBE-RATER</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <Chip label="🍳 Cooks every evening" at={40} hot />
            <Chip label="🥬 Farmers market Saturdays" at={48} />
            <Chip label="🏃 Run club" at={54} />
          </div>
        </Card>
        <Card pad={12} radius={18}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 17 }}>Fit for: smart kitchen scale</div>
              <div style={{ fontFamily: F.display, fontSize: 13, color: C.greyDeep }}>cooking × tech, real habit, not a one-off</div>
            </div>
            <div style={{ transform: `scale(${sp(frame, fps, 70, { damping: 9 })})` }}>
              <ScoreBadge score={92} size={50} />
            </div>
          </div>
        </Card>
        <div style={{ opacity: brief, transform: `translateY(${(1 - brief) * 60}px)` }}>
          <Card pad={12} radius={18} bg={C.sunshine}>
            <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 11 }}>💡 CONTENT IDEA</div>
            <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 21, lineHeight: 1.15, margin: "4px 0 12px" }}>
              “I built an AI sous-chef for my weeknight dinners”
            </div>
            {frame < 142 ? (
              <Chunky small bg={C.ink} fg={C.paper} pressAt={122}>
                Send brief to Jules
              </Chunky>
            ) : (
              <div style={{ transform: `scale(${deal})` }}>
                <Chunky small bg={C.mint}>
                  ✓ Jules said yes · paid collab
                </Chunky>
              </div>
            )}
          </Card>
        </div>
      </div>
      <Tap x={195} y={714} at={122} />
    </AbsoluteFill>
  );
}

export function UGC() {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  return (
    <>
      <SceneFrame
        side="left"
        blob={C.tomato}
        caption={
          <Caption
            step="16"
            kicker="Brands · UGC creators"
            lines={[["Brands", "find", "the"], [{ hi: "real", c: C.sunshine }, "vibe."]]}
            sub="UGC that’s actually authentic: Jules posts tech but cooks every evening, so a cook × tech brief fits. Brand and creator both win."
            at={4}
          />
        }
        phone={
          <Phone solidStatus>
            <BrandScreen />
          </Phone>
        }
        extra={
          <>
            <Sticker at={44} x={vertical ? 30 : 560} y={vertical ? 900 : 900} rot={-5}>
              💻 tech × 🍳 cooking
            </Sticker>
            <Sticker at={150} x={vertical ? 640 : 760} y={vertical ? 1660 : 200} rot={4} bg={C.mint}>
              <span style={{ color: "#fff" }}>Both win 🤝</span>
            </Sticker>
          </>
        }
      />
      {[14, 18, 22].map((a) => (
        <Sfx key={a} at={a} src="pop" volume={0.3} />
      ))}
      <Sfx at={40} src="boop" volume={0.55} />
      <Sfx at={48} src="pop" volume={0.3} />
      <Sfx at={54} src="pop" volume={0.3} />
      <Sfx at={70} src="tick" volume={0.5} />
      <Sfx at={80} src="whoosh" volume={0.35} />
      <Sfx at={122} src="tick" volume={0.7} />
      <Sfx at={124} src="send" volume={0.5} />
      <Sfx at={144} src="chime" volume={0.6} />
      <Sfx at={150} src="sparkle" volume={0.45} />
    </>
  );
}
