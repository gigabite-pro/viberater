import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { C, F } from "../theme";
import { Caption, Chunky, Face, PaperBg, Phone, Puck, SceneFrame, Sfx, Tap, TypeSfx, lerp, sp, typed, useLayout } from "../ui/kit";

// ---------------------------------------------------------------- 0. cold open
export function ColdOpen() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const words = ["Can", "I", "get", "your"];
  const big = sp(frame, fps, 26, { damping: 9, stiffness: 140 });
  const puck = sp(frame, fps, 4, { damping: 10 });
  const out = lerp(frame, 96, 120);
  return (
    <AbsoluteFill>
      <PaperBg />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column", gap: vertical ? 40 : 24, transform: `scale(${1 + out * 0.15})` }}>
        <div style={{ transform: `translateY(${(1 - puck) * -300}px) rotate(${Math.sin(frame / 8) * 4}deg)` }}>
          <Puck size={vertical ? 220 : 170} mood={frame > 30 ? "cheer" : "idle"} />
        </div>
        <div style={{ display: "flex", gap: 28, fontFamily: F.display, fontWeight: 800, fontSize: vertical ? 96 : 110, letterSpacing: -4, color: C.ink, flexWrap: "wrap", justifyContent: "center" }}>
          {words.map((w, i) => {
            const s = sp(frame, fps, 6 + i * 4, { damping: 12 });
            return (
              <span key={w} style={{ display: "inline-block", opacity: s, transform: `translateY(${(1 - s) * 60}px)` }}>
                {w}
              </span>
            );
          })}
        </div>
        <div
          style={{
            fontFamily: F.display,
            fontWeight: 800,
            fontSize: vertical ? 150 : 200,
            letterSpacing: -9,
            lineHeight: 0.9,
            color: C.ink,
            transform: `scale(${big}) rotate(${(1 - big) * -8}deg)`,
          }}
        >
          Vibe-<span style={{ color: C.tomato }}>Rater</span>?
        </div>
      </AbsoluteFill>
      <Sfx at={4} src="boop" volume={0.7} />
      <Sfx at={26} src="pop" volume={0.7} />
    </AbsoluteFill>
  );
}

// ---------------------------------------------------------------- 1. Maya's story
function StoryScreen() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sticker = sp(frame, fps, 14, { damping: 10 });
  const comment = typed("VIBE", frame, 70, 8);
  const sent = frame > 108;
  const heart = sp(frame, fps, 112, { damping: 8 });
  return (
    <AbsoluteFill style={{ background: C.ink }}>
      {/* the "photo": warm blocks of colour with Maya */}
      <AbsoluteFill style={{ background: `linear-gradient(160deg, ${C.tomato} 0%, #FF8A4C 45%, ${C.sunshine} 100%)` }} />
      <div style={{ position: "absolute", left: -60, top: 420, width: 300, height: 300, borderRadius: "50%", background: "#ffffff22" }} />
      <div style={{ position: "absolute", right: -80, top: 120, width: 260, height: 260, borderRadius: "50%", background: "#11111114" }} />
      <div style={{ position: "absolute", left: 95, top: 470, transform: `translateY(${Math.sin(frame / 20) * 4}px)` }}>
        <Face who="maya" size={200} border={false} bg="transparent" />
      </div>
      {/* progress bars */}
      <div style={{ position: "absolute", top: 58, left: 12, right: 12, display: "flex", gap: 4 }}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ flex: 1, height: 3, borderRadius: 2, background: "#ffffff55", overflow: "hidden" }}>
            <div style={{ width: i === 0 ? "100%" : i === 1 ? `${Math.min(100, frame * 0.7)}%` : "0%", height: "100%", background: "#fff" }} />
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", top: 72, left: 14, display: "flex", alignItems: "center", gap: 8 }}>
        <Face who="maya" size={34} />
        <div style={{ fontFamily: "-apple-system, system-ui", fontWeight: 700, color: "#fff", fontSize: 15 }}>maya.makes</div>
        <div style={{ fontFamily: "-apple-system, system-ui", color: "#ffffffbb", fontSize: 14 }}>2h</div>
      </div>
      {/* sticker */}
      <div style={{ position: "absolute", top: 190, left: 40, right: 40, transform: `scale(${sticker}) rotate(-4deg)` }}>
        <div style={{ background: C.white, border: `3px solid ${C.ink}`, borderRadius: 22, boxShadow: `6px 6px 0 ${C.ink}`, padding: "18px 18px", textAlign: "center" }}>
          <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 30, lineHeight: 1.05, color: C.ink }}>
            Comment <span style={{ background: C.sunshine, padding: "0 6px", borderRadius: 6 }}>VIBE</span> for my Vibe Pass 🎟️
          </div>
          <div style={{ fontFamily: F.display, fontWeight: 600, fontSize: 16, marginTop: 8, color: "#444" }}>meet my crew IRL this weekend</div>
        </div>
      </div>
      {/* reply bar */}
      <div style={{ position: "absolute", bottom: 34, left: 14, right: 14, display: "flex", gap: 10, alignItems: "center" }}>
        <div style={{ flex: 1, height: 46, borderRadius: 23, border: "1.5px solid #ffffffcc", display: "flex", alignItems: "center", padding: "0 18px", fontFamily: "-apple-system, system-ui", fontSize: 16, color: sent ? "#ffffffaa" : "#fff" }}>
          {sent ? "Send message" : comment.length ? <span style={{ fontWeight: 700 }}>{comment}<span style={{ opacity: frame % 20 < 10 ? 1 : 0 }}>|</span></span> : "Send message"}
        </div>
        <div style={{ fontSize: 28, transform: `scale(${1 + heart * 0.2})` }}>{sent ? "❤️" : "🤍"}</div>
        <div style={{ fontSize: 26, color: "#fff" }}>➤</div>
      </div>
      {sent ? (
        <div style={{ position: "absolute", bottom: 100, left: 20, opacity: lerp(frame, 108, 116), display: "flex", alignItems: "center", gap: 10 }}>
          <Face who="ana" size={36} />
          <div style={{ background: "#00000055", color: "#fff", borderRadius: 16, padding: "8px 14px", fontFamily: "-apple-system, system-ui", fontSize: 15 }}>
            <b>ana</b> VIBE
          </div>
        </div>
      ) : null}
      <Tap x={358} y={792} at={106} />
    </AbsoluteFill>
  );
}

export function Story() {
  return (
    <>
      <SceneFrame
        side="right"
        blob={C.sunshine}
        caption={<Caption step="01" kicker="IG story · comment-to-DM" lines={[["Maya", "posts"], ["a", "story."]]} sub="Her fans comment VIBE to grab her free Vibe Pass on Stan." at={6} />}
        phone={
          <Phone darkStatus bg={C.ink}>
            <StoryScreen />
          </Phone>
        }
      />
      <Sfx at={14} src="pop" />
      <TypeSfx at={70} chars={4} cps={8} every={1} />
      <Sfx at={106} src="send" volume={0.5} />
    </>
  );
}

// ---------------------------------------------------------------- 2. Stan auto-DM
function DMScreen() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const m1 = sp(frame, fps, 14, { damping: 13 });
  const m2 = sp(frame, fps, 34, { damping: 13 });
  const typing = frame > 20 && frame < 34;
  return (
    <AbsoluteFill style={{ background: "#fff" }}>
      <div style={{ position: "absolute", top: 52, left: 0, right: 0, height: 70, borderBottom: "1px solid #eee", display: "flex", alignItems: "center", gap: 10, padding: "0 16px" }}>
        <div style={{ fontSize: 26, color: C.ink }}>‹</div>
        <Face who="maya" size={38} />
        <div>
          <div style={{ fontFamily: "-apple-system, system-ui", fontWeight: 700, fontSize: 16 }}>maya.makes</div>
          <div style={{ fontFamily: "-apple-system, system-ui", fontSize: 12, color: "#888" }}>Active now</div>
        </div>
      </div>
      <div style={{ position: "absolute", top: 140, left: 0, right: 0, textAlign: "center", fontFamily: "-apple-system, system-ui", fontSize: 12, color: "#999" }}>
        Replied to your comment “VIBE”
      </div>
      <div style={{ position: "absolute", top: 172, left: 14, right: 60, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ alignSelf: "flex-start", background: "#EFEFEF", borderRadius: 20, padding: "10px 14px", fontFamily: "-apple-system, system-ui", fontSize: 16, lineHeight: 1.3, transform: `scale(${m1})`, transformOrigin: "left bottom" }}>
          Hey Ana! 🙌 Here’s my free Vibe Pass. My crew is meeting IRL soon 👀
        </div>
        {typing ? (
          <div style={{ alignSelf: "flex-start", background: "#EFEFEF", borderRadius: 18, padding: "12px 16px", display: "flex", gap: 5 }}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{ width: 8, height: 8, borderRadius: 4, background: "#999", opacity: 0.4 + 0.6 * Math.abs(Math.sin((frame + i * 4) / 5)) }} />
            ))}
          </div>
        ) : null}
        {frame >= 34 ? (
          <div style={{ alignSelf: "flex-start", width: 260, borderRadius: 20, overflow: "hidden", border: "1px solid #e5e5e5", transform: `scale(${m2})`, transformOrigin: "left bottom", background: "#fff" }}>
            <div style={{ height: 130, background: C.sunshine, display: "flex", alignItems: "center", justifyContent: "center", borderBottom: `2px solid ${C.ink}` }}>
              <div style={{ fontSize: 60 }}>🎟️</div>
            </div>
            <div style={{ padding: "10px 14px" }}>
              <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 18 }}>Maya’s Vibe Pass</div>
              <div style={{ fontFamily: "-apple-system, system-ui", fontSize: 13, color: "#777" }}>stan.store/maya · FREE</div>
              <div style={{ display: "inline-block", marginTop: 6, fontFamily: F.display, fontWeight: 800, fontSize: 11, background: C.sunshine, border: `2px solid ${C.ink}`, borderRadius: 999, padding: "2px 7px", whiteSpace: "nowrap" }}>🎟️ 20% off for Vibe-Rater members</div>
            </div>
          </div>
        ) : null}
      </div>
      <div style={{ position: "absolute", top: 470, left: 14, right: 14, display: "flex", justifyContent: "center", opacity: lerp(frame, 50, 60) }}>
        <div style={{ fontFamily: F.mono, fontSize: 12, color: "#999", border: "1px dashed #ccc", borderRadius: 10, padding: "6px 10px" }}>sent automatically by Stan</div>
      </div>
      <Tap x={145} y={330} at={88} />
    </AbsoluteFill>
  );
}

export function StanDM() {
  return (
    <>
      <SceneFrame
        side="left"
        blob={C.tomato}
        caption={<Caption step="02" kicker="Stan lead magnet" lines={[["Stan", "DMs", "the"], [{ hi: "link." }]]} sub="Stan’s comment-to-DM sends the fan straight to Maya’s free lead magnet: the Vibe Pass." at={4} />}
        phone={
          <Phone>
            <DMScreen />
          </Phone>
        }
      />
      <Sfx at={14} src="pop" />
      <Sfx at={34} src="ding" volume={0.45} />
      <Sfx at={88} src="tap" />
    </>
  );
}

// ---------------------------------------------------------------- 3. Vibe Pass form
function Field({ label, value, focus }: { label: string; value: string; focus?: boolean }) {
  const frame = useCurrentFrame();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <div style={{ fontFamily: F.display, fontWeight: 700, fontSize: 13, color: C.ink }}>{label}</div>
      <div
        style={{
          height: 44,
          border: `2px solid ${focus ? C.tomato : C.ink}`,
          borderRadius: 12,
          background: "#fff",
          display: "flex",
          alignItems: "center",
          padding: "0 12px",
          fontFamily: F.display,
          fontWeight: 600,
          fontSize: 17,
          color: C.ink,
        }}
      >
        {value}
        {focus ? <span style={{ opacity: frame % 20 < 10 ? 1 : 0, color: C.tomato }}>|</span> : null}
      </div>
    </div>
  );
}

function FormScreen() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const name = typed("Ana", frame, 12, 14);
  const phone = typed("+1 (416) 555-0104", frame, 22, 30);
  const email = typed("ana@example.com", frame, 44, 30);
  const artist = typed("Fred again..", frame, 82, 14);
  const focus = frame < 22 ? 0 : frame < 44 ? 1 : frame < 72 ? 2 : 3;
  const done = sp(frame, fps, 176, { damping: 12 });
  const scroll = lerp(frame, 64, 80) * 90;
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, transform: `translateY(${-scroll}px)` }}>
        <div style={{ height: 230, background: C.sunshine, borderBottom: `2px solid ${C.ink}`, display: "flex", alignItems: "flex-end", padding: "0 20px 16px", gap: 12 }}>
          <Face who="maya" size={58} />
          <div>
            <div style={{ fontFamily: F.mono, fontSize: 11, fontWeight: 700 }}>STAN.STORE/MAYA</div>
            <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 26, lineHeight: 1 }}>Maya’s Vibe Pass 🎟️</div>
          </div>
        </div>
        <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ fontFamily: F.display, fontWeight: 600, fontSize: 15, color: "#444", width: 240 }}>Join Maya's community on Vibe-Rater and get 20% off at her event.</div>
            <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 18, background: C.mint, color: "#fff", border: `2px solid ${C.ink}`, borderRadius: 10, padding: "4px 10px" }}>FREE</div>
          </div>
          <Field label="Name" value={name} focus={focus === 0} />
          <Field label="Phone" value={phone} focus={focus === 1} />
          <Field label="Email" value={email} focus={focus === 2} />
          <div style={{ background: "#fff", border: `2px dashed ${C.ink}`, borderRadius: 14, padding: 10, display: "flex", flexDirection: "column", gap: 6 }}>
            <Field label="Your #1 artist right now?" value={artist} focus={focus === 3} />
          </div>
          <Chunky pressAt={150} style={{ marginTop: 6 }}>Get my Vibe Pass</Chunky>
        </div>
      </div>
      <Tap x={195} y={600 - 90 + 20} at={150} />
      {frame > 170 ? (
        <AbsoluteFill style={{ background: C.mint, alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 12, opacity: done }}>
          <div style={{ fontSize: 80, transform: `scale(${done})` }}>✅</div>
          <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 30, color: "#fff" }}>You’re in!</div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
}

export function VibeForm() {
  const frame = useCurrentFrame();
  return (
    <>
      <SceneFrame
        side="right"
        blob={C.mint}
        caption={<Caption step="03" kicker="Lead magnet · Vibe Pass" lines={[["Name,", "phone,"], ["email", "+", "one"], [{ hi: "question." }]]} sub="“Your #1 artist right now?” That one answer becomes the hook." at={4} />}
        phone={
          <Phone>
            <FormScreen />
          </Phone>
        }
        extra={
          frame > 96 && frame < 172 ? (
            <div style={{ position: "absolute", left: 150, top: 840, opacity: lerp(frame, 96, 104) }}>
              <div style={{ fontFamily: F.mono, fontSize: 22, color: C.greyDeep }}>Stan → Zapier → Vibe-Rater webhook</div>
            </div>
          ) : null
        }
      />
      <TypeSfx at={12} chars={3} cps={14} every={1} />
      <TypeSfx at={22} chars={17} cps={30} every={3} />
      <TypeSfx at={44} chars={15} cps={30} every={3} />
      <TypeSfx at={82} chars={12} cps={14} every={2} />
      <Sfx at={150} src="tick" volume={0.7} />
      <Sfx at={172} src="chime" volume={0.6} />
    </>
  );
}

// ---------------------------------------------------------------- 4. iMessage
function Bubble({ children, me, at, style }: { children: React.ReactNode; me?: boolean; at: number; style?: React.CSSProperties }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = sp(frame, fps, at, { damping: 14, stiffness: 200 });
  if (frame < at) return null;
  return (
    <div
      style={{
        alignSelf: me ? "flex-end" : "flex-start",
        maxWidth: 290,
        background: me ? C.imsg : C.bubbleGrey,
        color: me ? "#fff" : "#111",
        borderRadius: 20,
        padding: "9px 14px",
        fontFamily: "-apple-system, system-ui",
        fontSize: 16,
        lineHeight: 1.32,
        transform: `scale(${s}) translateY(${(1 - s) * 20}px)`,
        transformOrigin: me ? "right bottom" : "left bottom",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function MessagesScreen() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const banner = interpolate(frame, [4, 14, 44, 54], [-120, 0, 0, -120], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const reply = typed("VIBE", frame, 120, 8);
  return (
    <AbsoluteFill style={{ background: "#fff" }}>
      <div style={{ position: "absolute", top: 50, left: 0, right: 0, height: 92, borderBottom: "1px solid #eee", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, background: "#F7F7F7" }}>
        <div style={{ width: 44, height: 44, borderRadius: 22, background: C.sunshine, border: `2px solid ${C.ink}`, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
          <Puck size={40} />
        </div>
        <div style={{ fontFamily: "-apple-system, system-ui", fontSize: 12, color: "#111" }}>Vibe-Rater ›</div>
      </div>
      <div style={{ position: "absolute", top: 156, left: 12, right: 12, display: "flex", flexDirection: "column", gap: 8 }}>
        <Bubble at={56}>
          Hey Ana! 3 people in Maya’s crew are into <b>Fred again..</b> too, and 3 of them are going to Vibe Night 👀 Your ticket #004 is saved 🎟️ Reply VIBE to see who.
        </Bubble>
        <Bubble at={72}>Join on Vibe-Rater → 20% off at her next meetup</Bubble>
        <Bubble me at={150}>VIBE</Bubble>
        <Bubble at={172}>Here’s who 👇</Bubble>
        {frame >= 186 ? (
          <div
            style={{
              alignSelf: "flex-start",
              width: 250,
              borderRadius: 18,
              overflow: "hidden",
              background: C.bubbleGrey,
              transform: `scale(${sp(frame, fps, 186, { damping: 14 })})`,
              transformOrigin: "left bottom",
            }}
          >
            <div style={{ height: 110, background: C.paper, display: "flex", alignItems: "center", justifyContent: "center", gap: -10, borderBottom: "1px solid #ddd" }}>
              {(["sarah", "emma", "liam"] as const).map((w, i) => (
                <div key={w} style={{ marginLeft: i ? -14 : 0 }}>
                  <Face who={w} size={56} blur={4} />
                </div>
              ))}
            </div>
            <div style={{ padding: "8px 12px" }}>
              <div style={{ fontFamily: "-apple-system, system-ui", fontWeight: 600, fontSize: 14 }}>See who’s into Fred again..</div>
              <div style={{ fontFamily: "-apple-system, system-ui", fontSize: 12, color: "#888" }}>viberater-three.vercel.app</div>
            </div>
          </div>
        ) : null}
      </div>
      {/* compose bar */}
      <div style={{ position: "absolute", bottom: 28, left: 12, right: 12, display: "flex", gap: 8, alignItems: "center" }}>
        <div style={{ width: 34, height: 34, borderRadius: 17, background: "#eee", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, color: "#888" }}>+</div>
        <div style={{ flex: 1, height: 38, borderRadius: 19, border: "1px solid #ccc", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 6px 0 14px", fontFamily: "-apple-system, system-ui", fontSize: 16 }}>
          <span style={{ color: reply && frame < 150 ? "#111" : "#aaa" }}>{frame < 150 && reply ? reply : "iMessage"}</span>
          {frame < 150 && reply.length === 4 ? <div style={{ width: 28, height: 28, borderRadius: 14, background: C.imsg, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, fontWeight: 800 }}>↑</div> : null}
        </div>
      </div>
      <Tap x={352} y={803} at={146} />
      <Tap x={140} y={560} at={226} />
      {/* notification banner */}
      <div style={{ position: "absolute", top: 54, left: 10, right: 10, transform: `translateY(${banner}px)`, zIndex: 70 }}>
        <div style={{ background: "rgba(245,245,245,0.97)", borderRadius: 22, padding: "12px 14px", display: "flex", gap: 10, boxShadow: "0 8px 30px rgba(0,0,0,0.18)" }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: "#34C759", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22 }}>💬</div>
          <div style={{ flex: 1, fontFamily: "-apple-system, system-ui" }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Vibe-Rater</div>
            <div style={{ fontSize: 13, color: "#333" }}>Hey Ana! 3 people in Maya’s crew are into Fred again.. too…</div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
}

export function IMessage() {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  return (
    <>
      <SceneFrame
        side="left"
        blob={C.sunshine}
        caption={<Caption step="04" kicker="iMessage · download hook" lines={[["We", "text", "them"], ["a", { hi: "reason." }]]} sub="Not “download our app”: who in Maya’s crew shares their vibe, plus a saved ticket. Reply VIBE for the link." at={4} />}
        phone={
          <Phone>
            <MessagesScreen />
          </Phone>
        }
        extra={
          !vertical && frame > 60 && frame < 140 ? (
            <div style={{ position: "absolute", right: 150, top: 760, opacity: lerp(frame, 64, 74) }}>
              <div style={{ fontFamily: F.mono, fontSize: 22, color: C.greyDeep, width: 720 }}>
                “Fred again..” → hashed → matched against Maya’s fans
              </div>
            </div>
          ) : null
        }
      />
      <Sfx at={4} src="buzz" volume={0.5} />
      <Sfx at={8} src="ding" volume={0.55} />
      <TypeSfx at={120} chars={4} cps={8} every={1} />
      <Sfx at={147} src="send" volume={0.55} />
      <Sfx at={172} src="ding" volume={0.4} />
      <Sfx at={226} src="tap" />
    </>
  );
}
