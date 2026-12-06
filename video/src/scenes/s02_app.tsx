import React from "react";
import { AbsoluteFill, interpolate, interpolateColors, useCurrentFrame, useVideoConfig } from "remotion";
import { C, F, heat } from "../theme";
import { hasLive } from "../live";
import { Caption, Card, Chunky, Face, NAMES, Phone, Pill, Puck, SceneFrame, ScoreBadge, Sfx, Sticker, Tap, Who, lerp, sp, useLayout } from "../ui/kit";

// ---------------------------------------------------------------- 5. teaser page (/get)
function TeaserScreen() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rows: { who: Who; init: string; going: boolean }[] = [
    { who: "sarah", init: "S", going: true },
    { who: "emma", init: "E", going: true },
    { who: "liam", init: "L", going: true },
  ];
  const hi = lerp(frame, 22, 36);
  const scroll = lerp(frame, 120, 140) * 100;
  const pulse = frame > 150 ? 1 + 0.03 * Math.sin((frame - 150) / 3) : 1;
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      <div style={{ position: "absolute", top: 66, left: 0, right: 0, height: 26, display: "flex", justifyContent: "center", transform: `translateY(${-scroll}px)` }}>
        <div style={{ fontFamily: "-apple-system, system-ui", fontSize: 12, background: "#e9e5da", borderRadius: 8, padding: "4px 12px", color: "#555" }}>🔒 viberater-three.vercel.app/get</div>
      </div>
      <div style={{ position: "absolute", top: 106, left: 18, right: 18, display: "flex", flexDirection: "column", gap: 14, transform: `translateY(${-scroll}px)` }}>
        <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 12, opacity: lerp(frame, 4, 12) }}>MAYA’S VIBE PASS</div>
        <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 31, lineHeight: 1.06, letterSpacing: -1, opacity: lerp(frame, 6, 16) }}>
          3 people in Maya’s crew are into{" "}
          <span style={{ background: `linear-gradient(${C.sunshine}, ${C.sunshine}) no-repeat left / ${hi * 100}% 100%`, padding: "0 5px" }}>Fred again..</span> too.
        </div>
        <div style={{ fontFamily: F.display, fontSize: 17, fontWeight: 500, opacity: lerp(frame, 24, 32) }}>
          3 of them are going to <b>Vibe Night</b> 👀
        </div>
        <Card pad={14} radius={18}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {rows.map((r, i) => {
              const s = sp(frame, fps, 34 + i * 8, { damping: 13 });
              return (
                <div key={r.init} style={{ display: "flex", alignItems: "center", gap: 12, opacity: s, transform: `translateX(${(1 - s) * 40}px)` }}>
                  <Face who={r.who} size={44} blur={5} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 16, letterSpacing: 2 }}>{r.init}•••••</div>
                    <div style={{ fontFamily: F.display, fontSize: 13, opacity: 0.75 }}>into Fred again..</div>
                  </div>
                  {r.going ? <Pill bg={C.tomato} fg="#fff">going</Pill> : null}
                </div>
              );
            })}
            <div style={{ fontFamily: F.display, fontSize: 12, opacity: 0.6, textAlign: "center" }}>🔒 Names unlock in the app</div>
          </div>
        </Card>
        <div style={{ transform: `scale(${sp(frame, fps, 70, { damping: 10 })}) rotate(-1.5deg)` }}>
          <Card bg={C.sunshine} pad={14} radius={18}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div style={{ fontSize: 40 }}>🎟️</div>
              <div>
                <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 12 }}>TICKET #004</div>
                <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 21 }}>Vibe Night</div>
                <div style={{ fontFamily: F.display, fontSize: 13 }}>Saved for you. It lives in the app.</div>
                <div style={{ display: "inline-block", marginTop: 6, fontFamily: F.display, fontWeight: 800, fontSize: 12, background: C.sunshine, border: `2px solid ${C.ink}`, borderRadius: 999, padding: "2px 9px" }}>🎟️ 20% off for Vibe-Rater members</div>
              </div>
            </div>
          </Card>
        </div>
        <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 16, lineHeight: 1.2, textAlign: "center", opacity: lerp(frame, 84, 96) }}>Join Maya's community on Vibe-Rater and get 20% off at her event.</div>
        <div style={{ transform: `scale(${pulse})` }}>
          <Chunky pressAt={176} style={{ marginTop: 4 }}>
            See who · open Vibe-Rater
          </Chunky>
        </div>
        <div style={{ fontFamily: F.display, fontSize: 12, opacity: 0.7, textAlign: "center" }}>Sign in with Google using the email you gave Stan.</div>
      </div>
      <Tap x={195} y={614} at={176} />
    </AbsoluteFill>
  );
}

export function Teaser() {
  return (
    <>
      <SceneFrame
        side="right"
        blob={C.tomato}
        caption={<Caption step="05" kicker="Personal teaser + ticket" lines={[["Blurred", "faces."], [{ hi: "Real", c: C.sunshine }, "reasons."]]} sub="Their matches, who’s going, and a ticket: all unlock in the app." at={4} />}
        phone={
          <Phone solidStatus>
            <TeaserScreen />
          </Phone>
        }
      />
      <Sfx at={34} src="pop" volume={0.35} />
      <Sfx at={42} src="pop" volume={0.35} />
      <Sfx at={50} src="pop" volume={0.35} />
      <Sfx at={70} src="boop" volume={0.5} />
      <Sfx at={176} src="tick" volume={0.7} />
    </>
  );
}

// ---------------------------------------------------------------- 6. sign in → sync → receipt
const VECTOR = [
  0.82, 0.1, 0.64, 0.0, 0.31, 0.77, 0.05, 0.4, 0.92, 0.12, 0.0, 0.55, 0.21, 0.68, 0.03, 0.47, 0.15, 0.88, 0.0, 0.36, 0.59, 0.07, 0.73, 0.26, 0.11,
  0.94, 0.33, 0.0, 0.62, 0.18, 0.45, 0.8, 0.02, 0.29, 0.71, 0.14, 0.5, 0.06, 0.39, 0.84, 0.23, 0.0, 0.57, 0.66, 0.09, 0.42, 0.75, 0.19,
];

function SyncRow({ icon, name, detail, at, color }: { icon: string; name: string; detail: string; at: number; color: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = sp(frame, fps, at, { damping: 13 });
  const done = frame > at + 18;
  return (
    <div style={{ opacity: s, transform: `translateY(${(1 - s) * 20}px)` }}>
      <Card pad={12} radius={16}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, background: color, border: `2px solid ${C.ink}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>{icon}</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 16 }}>{name}</div>
            <div style={{ fontFamily: F.display, fontSize: 12, color: C.greyDeep }}>{detail}</div>
          </div>
          {done ? (
            <div style={{ width: 28, height: 28, borderRadius: 14, background: C.mint, border: `2px solid ${C.ink}`, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 15, transform: `scale(${sp(frame, fps, at + 18, { damping: 9 })})` }}>✓</div>
          ) : (
            <div style={{ fontFamily: F.mono, fontSize: 12, color: C.greyDeep }}>…</div>
          )}
        </div>
      </Card>
    </div>
  );
}

function SyncScreen() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  // phase A: welcome (0-58), B: sync (58-170), C: receipt (170+)
  const phase = frame < 58 ? 0 : frame < 172 ? 1 : 2;
  const toB = lerp(frame, 56, 66);
  const toC = lerp(frame, 170, 182);
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      {/* welcome */}
      {phase === 0 || toB < 1 ? (
        <AbsoluteFill style={{ transform: `translateX(${-toB * 390}px)`, alignItems: "center", paddingTop: 150, gap: 18 }}>
          <div style={{ transform: `translateY(${Math.sin(frame / 7) * 5}px)` }}>
            <Puck size={150} />
          </div>
          <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 36, letterSpacing: -1, textAlign: "center", lineHeight: 1.02, padding: "0 30px" }}>Can I get your Vibe-Rater?</div>
          <div style={{ fontFamily: F.display, fontSize: 15, color: "#555", textAlign: "center", padding: "0 40px" }}>Bump phones, find who shares your vibe at events, get vouched in.</div>
          <div style={{ position: "absolute", bottom: 70, left: 24, right: 24 }}>
            <Chunky bg={C.white} fg={C.ink} pressAt={36}>
              <span style={{ fontFamily: "-apple-system, system-ui", fontWeight: 800, fontSize: 18 }}>
                <span style={{ color: "#4285F4" }}>G</span>
              </span>
              Continue with Google
            </Chunky>
          </div>
          <Tap x={195} y={756} at={36} />
        </AbsoluteFill>
      ) : null}
      {/* sync */}
      {phase >= 1 ? (
        <AbsoluteFill style={{ transform: `translateX(${(1 - toB) * 390 - toC * 390}px)`, padding: "70px 18px 0", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Puck size={64} mood="thinking" spin={frame * 9} />
            <div>
              <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 26, letterSpacing: -0.6 }}>{frame < 150 ? "Plug in your feeds" : "Reading your vibe…"}</div>
              <div style={{ fontFamily: F.display, fontSize: 13, color: C.greyDeep }}>Signed in as Ana · Maya is your first connection</div>
            </div>
          </div>
          <SyncRow icon="▶️" name="YouTube" detail="30 channels · Fireship, Veritasium, A24…" at={72} color="#FFD6CC" />
          <SyncRow icon="🎧" name="Spotify" detail="30 artists · Fred again.., Kaytranada…" at={88} color="#C9F0D8" />
          <SyncRow icon="✉️" name="Gmail vibe receipts" detail="Senders only: Live Nation, Eventbrite, Strava" at={104} color="#FFEBB0" />
          <SyncRow icon="🏃" name="Strava · Letterboxd · Hevy" detail="optional extras" at={120} color="#E8E2D4" />
          <div style={{ marginTop: 8 }}>
            <Chunky pressAt={150}>Sync my vibe</Chunky>
          </div>
          <Tap x={195} y={588} at={150} />
        </AbsoluteFill>
      ) : null}
      {/* receipt */}
      {phase === 2 ? (
        <AbsoluteFill style={{ transform: `translateX(${(1 - toC) * 390}px)`, padding: "66px 18px 0", gap: 10 }}>
          <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 12, color: C.tomato }}>PRIVACY RECEIPT</div>
          <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 27, lineHeight: 1.04, letterSpacing: -0.8 }}>Everything we store about your taste.</div>
          <Card pad={12} radius={16}>
            <div style={{ display: "flex", justifyContent: "space-between", fontFamily: F.display, fontWeight: 800, fontSize: 15, marginBottom: 8 }}>
              <span>Vibe vector</span>
              <span style={{ fontFamily: F.mono, fontSize: 12, color: C.greyDeep }}>48 numbers</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(8, 1fr)", gap: 4 }}>
              {VECTOR.map((v, i) => {
                const s = lerp(frame, 182 + i * 1.2, 190 + i * 1.2);
                return (
                  <div
                    key={i}
                    style={{
                      height: 22,
                      borderRadius: 5,
                      border: `1.5px solid ${C.ink}`,
                      background: interpolateColors(v, [0, 0.5, 1], [C.white, C.sunshine, C.tomato]),
                      fontFamily: F.mono,
                      fontSize: 9,
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: v > 0.75 ? "#fff" : C.ink,
                      opacity: s,
                      transform: `scale(${0.6 + 0.4 * s})`,
                    }}
                  >
                    {v.toFixed(2).slice(1)}
                  </div>
                );
              })}
            </div>
          </Card>
          <Card pad={12} radius={16}>
            <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 15, marginBottom: 6 }}>Hashed items</div>
            {["a3f9c1…e07b", "5d02be…91c4", "c88a7f…3d12"].map((h, i) => (
              <div key={h} style={{ fontFamily: F.mono, fontSize: 12, color: "#444", opacity: lerp(frame, 230 + i * 5, 238 + i * 5) }}>
                #{h}
              </div>
            ))}
            <div style={{ fontFamily: F.display, fontSize: 12, color: C.greyDeep, marginTop: 4 }}>The server knows that you match, never why.</div>
          </Card>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
}

export function Sync() {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const cap =
    frame < 172 ? (
      <Caption key="a" step="06" kicker="Sync my vibe" lines={[["Google", "in."], ["Your", { hi: "taste", c: C.sunshine }], ["synced."]]} sub="YouTube, Spotify and Gmail receipts become a vibe in seconds." at={4} />
    ) : (
      <Caption key="b" step="06" kicker="Privacy Receipt · Vibe Vector" lines={[["Matching", "runs"], ["on", { hi: "48", c: C.mint }, "numbers."]]} sub="Plus hashed items. Your phone decodes what you share; the server never sees why." at={172} />
    );
  return (
    <>
      <SceneFrame
        side="left"
        blob={frame < 172 ? C.sunshine : C.mint}
        caption={cap}
        phone={
          <Phone>
            <SyncScreen />
          </Phone>
        }
      />
      <Sfx at={36} src="tick" volume={0.7} />
      <Sfx at={58} src="whoosh" volume={0.4} />
      {[90, 106, 122, 138].map((a) => (
        <Sfx key={a} at={a} src="pop" volume={0.35} />
      ))}
      <Sfx at={150} src="tick" volume={0.7} />
      <Sfx at={172} src="whoosh" volume={0.4} />
      <Sfx at={186} src="chime" volume={0.45} />
      {!vertical ? null : null}
    </>
  );
}

// ---------------------------------------------------------------- 7. connections + 3D vibe map
type Node3 = { x: number; y: number; z: number; who?: Who; c: string; r: number; second?: boolean };
const NODES: Node3[] = (() => {
  const out: Node3[] = [{ x: 0, y: 0, z: 0, who: "ana", c: C.sunshine, r: 22 }];
  const friends: Who[] = ["maya", "sarah", "liam"];
  friends.forEach((w, i) => {
    const a = (i / 3) * Math.PI * 2;
    out.push({ x: Math.cos(a) * 90, y: (i - 1) * 30, z: Math.sin(a) * 90, who: w, c: C.white, r: 18 });
  });
  for (let k = 0; k < 14; k++) {
    const a = k * 2.39996;
    const rr = 150 + (k % 3) * 18;
    out.push({ x: Math.cos(a) * rr, y: Math.sin(k * 1.7) * 90, z: Math.sin(a) * rr, c: [C.tomato, C.sunshine, C.grey][k % 3], r: 9 + (k % 3) * 2, second: true });
  }
  return out;
})();
const EDGES: [number, number][] = [
  [0, 1], [0, 2], [0, 3],
  ...NODES.map((_, i) => i).filter((i) => i >= 4).map((i) => [1 + ((i * 7) % 3), i] as [number, number]),
];

export function VibeMap({ width = 354, height = 300, frame, rotSpeed = 0.012, grow = 1, labels = true }: { width?: number; height?: number; frame: number; rotSpeed?: number; grow?: number; labels?: boolean }) {
  const rot = frame * rotSpeed + 0.4;
  const tilt = 0.32;
  const proj = NODES.map((n) => {
    const x = n.x * Math.cos(rot) - n.z * Math.sin(rot);
    const z0 = n.x * Math.sin(rot) + n.z * Math.cos(rot);
    const y = n.y * Math.cos(tilt) - z0 * Math.sin(tilt);
    const z = n.y * Math.sin(tilt) + z0 * Math.cos(tilt);
    const s = 420 / (420 + z);
    return { sx: width / 2 + x * s * 0.95, sy: height / 2 + y * s * 0.95, s, z, n };
  });
  const order = proj.map((p, i) => i).sort((a, b) => proj[b].z - proj[a].z);
  return (
    <svg width={width} height={height}>
      {EDGES.map(([a, b], i) => {
        const g = Math.min(1, Math.max(0, grow * 1.4 - (b / NODES.length) * 0.8));
        if (g <= 0) return null;
        const pa = proj[a], pb = proj[b];
        return (
          <line
            key={i}
            x1={pa.sx}
            y1={pa.sy}
            x2={pa.sx + (pb.sx - pa.sx) * g}
            y2={pa.sy + (pb.sy - pa.sy) * g}
            stroke={b <= 3 ? C.tomato : C.ink}
            strokeOpacity={b <= 3 ? 0.9 : 0.25}
            strokeWidth={b <= 3 ? 3 : 1.6}
            strokeDasharray={b <= 3 ? undefined : "4 4"}
          />
        );
      })}
      {order.map((i) => {
        const p = proj[i];
        const g = Math.min(1, Math.max(0, grow * 1.4 - (i / NODES.length) * 0.8));
        const r = p.n.r * p.s * g;
        if (r <= 0.5) return null;
        return (
          <g key={i}>
            <circle cx={p.sx + 2.5} cy={p.sy + 2.5} r={r} fill={C.ink} />
            <circle cx={p.sx} cy={p.sy} r={r} fill={p.n.c} stroke={C.ink} strokeWidth={2} />
            <circle cx={p.sx - r * 0.35} cy={p.sy - r * 0.35} r={r * 0.28} fill="#fff" opacity={p.n.second ? 0.55 : 0.7} />
            {p.n.who && labels ? (
              <text x={p.sx} y={p.sy + r + 14} textAnchor="middle" fontFamily="Bricolage" fontWeight={800} fontSize={12} fill={C.ink}>
                {p.n.who === "ana" ? "You" : NAMES[p.n.who]}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

export function MatchCard({ score, via, why, who, at, warm }: { score: number; via: string; why: string; who: Who; at: number; warm?: boolean }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = sp(frame, fps, at, { damping: 13 });
  return (
    <div style={{ opacity: s, transform: `translateY(${(1 - s) * 30}px)` }}>
      <Card pad={10} radius={16}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Face who={who} size={42} blur={6} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 14, letterSpacing: 1.5 }}>
              ••••••• <span style={{ letterSpacing: 0, fontWeight: 600, fontSize: 11, color: C.greyDeep }}>via {via}</span>
            </div>
            <div style={{ fontFamily: F.display, fontSize: 12, color: "#444", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{why}</div>
            {warm ? <div style={{ fontFamily: F.display, fontSize: 11, fontWeight: 700, color: C.tomato }}>📸 warm intro</div> : null}
          </div>
          <ScoreBadge score={score} size={44} />
        </div>
      </Card>
    </div>
  );
}

function PeopleScreen() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const friends: Who[] = ["maya", "sarah", "liam"];
  return (
    <AbsoluteFill style={{ background: C.paper, padding: "62px 16px 0", gap: 8, display: "flex", flexDirection: "column" }}>
      <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 28, letterSpacing: -0.8 }}>Your people</div>
      <div style={{ display: "flex", gap: 12 }}>
        {friends.map((w, i) => {
          const s = sp(frame, fps, 6 + i * 4, { damping: 10 });
          return (
            <div key={w} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, transform: `scale(${s})` }}>
              <Face who={w} size={48} />
              <div style={{ fontFamily: F.display, fontWeight: 700, fontSize: 11 }}>{NAMES[w]}</div>
            </div>
          );
        })}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, opacity: lerp(frame, 20, 30) }}>
          <div style={{ width: 48, height: 48, borderRadius: 24, border: `2px dashed ${C.ink}`, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: F.display, fontWeight: 800, fontSize: 20 }}>+</div>
          <div style={{ fontFamily: F.display, fontWeight: 700, fontSize: 11 }}>Bump</div>
        </div>
      </div>
      <div style={{ position: "relative", height: 290, margin: "0 -16px" }}>
        <VibeMap width={390} height={290} frame={frame} grow={lerp(frame, 10, 70)} />
        <div style={{ position: "absolute", right: 16, bottom: 4, fontFamily: F.mono, fontSize: 10, color: C.greyDeep }}>drag to spin</div>
      </div>
      <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 18 }}>Through your people</div>
      <MatchCard score={81} via="Sarah" why="You both love Aftersun · Parkdale Roadrunners" who="emma" at={84} warm />
      <MatchCard score={72} via="Liam" why="Fred again.. · Kaytranada · run club" who="jules" at={96} />
      <MatchCard score={58} via="Maya" why="Into indie film like you" who="josh" at={108} />
    </AbsoluteFill>
  );
}

export function Graph3D() {
  const { vertical } = useLayout();
  return (
    <>
      <SceneFrame
        side="right"
        blob={C.sunshine}
        caption={<Caption step="08" kicker="2nd-degree · Vibe Score" lines={[["Friends", "of"], ["friends,", { hi: "blurred." }]]} sub="See who you’d click with through your people, with a Vibe Score. Names stay hidden until someone vouches." at={4} />}
        phone={
          <Phone>
            <PeopleScreen />
          </Phone>
        }
        extra={<Sticker at={110} x={vertical ? 640 : 960} y={vertical ? 1280 : 760} rot={-6} bg={C.tomato}><span style={{ color: "#fff" }}>81% vibe 🔥</span></Sticker>}
      />
      <Sfx at={6} src="pop" volume={0.3} />
      <Sfx at={10} src="pop" volume={0.3} />
      <Sfx at={14} src="pop" volume={0.3} />
      <Sfx at={84} src="tick" volume={0.5} />
      <Sfx at={96} src="tick" volume={0.5} />
      <Sfx at={108} src="tick" volume={0.5} />
      <Sfx at={110} src="boop" volume={0.5} />
    </>
  );
}

// ---------------------------------------------------------------- 8. event → check in → radar
function EventScreen() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const banner = interpolate(frame, [40, 50, 86, 96], [-130, 0, 0, -130], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const radar = frame > 132;
  const toR = lerp(frame, 128, 140);
  const sweep = frame * 6;
  const dots: { who: Who; a: number; d: number; s: number }[] = [
    { who: "liam", a: -0.6, d: 52, s: 65 },
    { who: "jules", a: 1.2, d: 90, s: 58 },
    { who: "josh", a: 2.6, d: 110, s: 47 },
    { who: "ben", a: 3.9, d: 75, s: 52 },
    { who: "sarah", a: 5.0, d: 120, s: 44 },
  ];
  const nudge = sp(frame, fps, 214, { damping: 12 });
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      {/* events list */}
      <AbsoluteFill style={{ padding: "64px 16px 0", gap: 12, display: "flex", flexDirection: "column", transform: `translateX(${-toR * 390}px)` }}>
        <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 30, letterSpacing: -0.8 }}>Events</div>
        <div style={{ transform: `scale(${sp(frame, fps, 56, { damping: 12 })})` }}>
          <Card pad={14} radius={20}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <Pill bg={C.tomato} fg="#fff">● LIVE NOW</Pill>
                <div style={{ fontFamily: F.mono, fontSize: 12 }}>by Maya</div>
              </div>
              <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 28, letterSpacing: -0.6 }}>Vibe Night</div>
              <div style={{ fontFamily: F.display, fontSize: 14, color: "#444" }}>Stan HQ, 100 Queens Quay E · 8pm</div>
              <div style={{ background: C.sunshine, border: `2px solid ${C.ink}`, borderRadius: 12, padding: "6px 10px", fontFamily: F.mono, fontWeight: 700, fontSize: 12 }}>🎟️ TICKET #004 · You’re on the list</div>
              <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 13, color: C.tomatoDeep }}>🎟️ 20% off for Vibe-Rater members</div>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                {(["sarah", "emma", "liam", "josh"] as Who[]).map((w, i) => (
                  <div key={w} style={{ marginLeft: i ? -12 : 0 }}>
                    <Face who={w} size={30} blur={i > 0 ? 3 : 0} />
                  </div>
                ))}
                <div style={{ fontFamily: F.display, fontWeight: 700, fontSize: 13, marginLeft: 6 }}>42 going</div>
              </div>
              <Chunky pressAt={120}>I’m here</Chunky>
            </div>
          </Card>
        </div>
        <Tap x={195} y={381} at={120} />
      </AbsoluteFill>
      {/* radar */}
      {radar ? (
        <AbsoluteFill style={{ padding: "64px 16px 0", gap: 10, display: "flex", flexDirection: "column", transform: `translateX(${(1 - toR) * 390}px)` }}>
          <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 12, color: C.mint }}>✓ YOU’RE CHECKED IN · VIBE NIGHT</div>
          <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 26, letterSpacing: -0.6, lineHeight: 1.05 }}>Who here shares your vibe</div>
          <div style={{ position: "relative", width: 358, height: 330, alignSelf: "center" }}>
            <svg width={358} height={330} style={{ position: "absolute", inset: 0 }}>
              {[45, 95, 145].map((r) => (
                <circle key={r} cx={179} cy={165} r={r} fill="none" stroke={C.ink} strokeOpacity={0.18} strokeWidth={2} />
              ))}
              <path d={`M179 165 L${179 + 140 * Math.cos(((sweep - 90) * Math.PI) / 180)} ${165 + 140 * Math.sin(((sweep - 90) * Math.PI) / 180)} A140 140 0 0 0 ${179 + 140 * Math.cos(((sweep - 140) * Math.PI) / 180)} ${165 + 140 * Math.sin(((sweep - 140) * Math.PI) / 180)} Z`} fill={C.tomato} fillOpacity={0.18} />
            </svg>
            <div style={{ position: "absolute", left: 179 - 22, top: 165 - 22 }}>
              <Face who="ana" size={44} />
            </div>
            {dots.map((d, i) => {
              const s = sp(frame, fps, 146 + i * 6, { damping: 10 });
              const x = 179 + Math.cos(d.a) * d.d * 1.15;
              const y = 165 + Math.sin(d.a) * d.d * 1.05;
              const isLiam = d.who === "liam";
              return (
                <div key={d.who} style={{ position: "absolute", left: x - 19, top: y - 19, transform: `scale(${s * (isLiam ? 1.2 + 0.06 * Math.sin(frame / 4) : 1)})` }}>
                  <Face who={d.who} size={38} bg={heat(d.s)} />
                  <div style={{ position: "absolute", right: -14, top: -8, fontFamily: F.mono, fontWeight: 700, fontSize: 10, background: heat(d.s), border: `1.5px solid ${C.ink}`, borderRadius: 8, padding: "1px 4px" }}>{d.s}</div>
                </div>
              );
            })}
          </div>
          <div style={{ opacity: lerp(frame, 180, 192), transform: `translateY(${(1 - lerp(frame, 180, 192)) * 20}px)` }}>
            <Card pad={12} radius={16} bg={C.white}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Face who="liam" size={44} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 17 }}>Liam</div>
                  <div style={{ fontFamily: F.display, fontSize: 12, color: "#444" }}>Perfect Days · Dune: Part Two · Toronto Run Collective</div>
                </div>
                <ScoreBadge score={65} size={44} />
              </div>
              <div style={{ marginTop: 10 }}>
                <Chunky small bg={C.ink} fg={C.paper}>📡 Find Liam</Chunky>
              </div>
            </Card>
          </div>
        </AbsoluteFill>
      ) : null}
      {/* event text */}
      <div style={{ position: "absolute", top: 54, left: 10, right: 10, transform: `translateY(${banner}px)`, zIndex: 70 }}>
        <div style={{ background: "rgba(245,245,245,0.97)", borderRadius: 22, padding: "12px 14px", display: "flex", gap: 10, boxShadow: "0 8px 30px rgba(0,0,0,0.18)" }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: "#34C759", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22 }}>💬</div>
          <div style={{ flex: 1, fontFamily: "-apple-system, system-ui" }}>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Vibe-Rater</div>
            <div style={{ fontSize: 13, color: "#333" }}>🎉 Maya dropped Vibe Night · tonight 8pm, ticket #004 saved. Join on Vibe-Rater → 20% off at her next meetup</div>
          </div>
        </div>
      </div>
      {/* nudge */}
      {frame > 214 ? (
        <div style={{ position: "absolute", top: 54, left: 10, right: 10, transform: `translateY(${(1 - nudge) * -130}px)`, zIndex: 70 }}>
          <div style={{ background: C.ink, borderRadius: 20, padding: "12px 14px", boxShadow: "0 8px 30px rgba(0,0,0,0.25)" }}>
            <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 15, color: C.paper, lineHeight: 1.25 }}>
              👀 Someone here shares your vibe on <span style={{ color: C.sunshine }}>Perfect Days</span> · Liam 65%
            </div>
          </div>
        </div>
      ) : null}
    </AbsoluteFill>
  );
}

function CreatorDrop({ frame }: { frame: number }) {
  const { fps } = useVideoConfig();
  const s = sp(frame, fps, 6, { damping: 12 });
  return (
    <div style={{ transform: `scale(${s}) rotate(-3deg)`, width: 330 }}>
      <Card pad={16} radius={20} bg={C.white}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <Face who="maya" size={40} />
          <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 13 }}>CREATOR MODE · MAYA</div>
        </div>
        <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 22, marginBottom: 8 }}>Drop a Vibe Lure 🎟️</div>
        <div style={{ border: `2px solid ${C.ink}`, borderRadius: 12, padding: "8px 10px", fontFamily: F.display, fontWeight: 700, fontSize: 17, marginBottom: 6 }}>Vibe Night</div>
        <div style={{ border: `2px solid ${C.ink}`, borderRadius: 12, padding: "8px 10px", fontFamily: F.display, fontSize: 14, marginBottom: 10 }}>🎟️ 20% off for Vibe-Rater members</div>
        <Chunky pressAt={30} small>Drop it & text my fans</Chunky>
      </Card>
    </div>
  );
}

export function EventScene() {
  const frame = useCurrentFrame();
  const { vertical } = useLayout();
  const cap =
    frame < 136 ? (
      <Caption key="a" step="09" kicker="Vibe Lure · creator event" lines={[["Maya", "drops"], [{ hi: "Vibe Night." }]]} sub="Every fan gets a text. At the door: one tap, I’m here." at={4} />
    ) : (
      <Caption key="b" step="09" kicker="Vibe radar · IRL nudge" lines={[["Who", "here"], ["shares", "your"], [{ hi: "vibe?", c: C.sunshine }]]} sub="The best new match floats to the top, and you both get a nudge." at={136} />
    );
  const dropOut = lerp(frame, 40, 52);
  return (
    <>
      <SceneFrame
        side="left"
        blob={C.tomato}
        caption={cap}
        phone={
          <Phone>
            <EventScreen />
          </Phone>
        }
        extra={
          frame < 56 ? (
            <div style={{ position: "absolute", left: vertical ? 375 : 300, top: vertical ? 1150 : 360, opacity: 1 - dropOut, transform: `translateY(${dropOut * 60}px) scale(${1 - dropOut * 0.4})`, zIndex: 50 }}>
              <CreatorDrop frame={frame} />
            </div>
          ) : null
        }
      />
      <Sfx at={6} src="pop" volume={0.5} />
      <Sfx at={30} src="tick" volume={0.7} />
      <Sfx at={36} src="whoosh" volume={0.4} />
      <Sfx at={42} src="buzz" volume={0.5} />
      <Sfx at={44} src="ding" volume={0.5} />
      <Sfx at={120} src="tick" volume={0.7} />
      <Sfx at={130} src="whoosh" volume={0.4} />
      {[146, 152, 158, 164, 170].map((a) => (
        <Sfx key={a} at={a} src="pop" volume={0.3} />
      ))}
      <Sfx at={214} src="chime" volume={0.55} />
    </>
  );
}

// ---------------------------------------------------------------- 9. Find My Vibe-Rater
function FindScreen() {
  const frame = useCurrentFrame();
  const dist = interpolate(frame, [10, 150], [24, 1.2], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: (t) => 1 - Math.pow(1 - t, 1.6) });
  const heatT = interpolate(dist, [2, 12, 24], [1, 0.5, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const bg = interpolateColors(heatT, [0, 0.5, 1], [C.paperDeep, C.sunshine, C.tomato]);
  const label = dist > 15 ? "Cold" : dist > 6 ? "Warmer…" : dist > 2.5 ? "Hot!" : "Right here!";
  const angle = interpolate(frame, [0, 40, 80, 120, 160], [70, 20, -25, 8, 0], { extrapolateRight: "clamp" }) + Math.sin(frame / 6) * 4;
  const pulse = 1 + 0.04 * Math.sin(frame / (dist > 6 ? 6 : 3));
  return (
    <AbsoluteFill style={{ background: bg, alignItems: "center", paddingTop: 70 }}>
      <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 12, color: C.ink }}>FINDING · UWB PRECISE</div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
        <Face who="liam" size={46} />
        <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 28 }}>Liam</div>
        <ScoreBadge score={65} size={40} />
      </div>
      <div style={{ position: "relative", width: 300, height: 300, marginTop: 24, transform: `scale(${pulse})` }}>
        <div style={{ position: "absolute", inset: 0, borderRadius: "50%", border: `3px solid ${C.ink}`, background: "#ffffff55" }} />
        <div style={{ position: "absolute", inset: 40, borderRadius: "50%", border: `2px solid ${C.ink}`, opacity: 0.3 }} />
        <svg width={300} height={300} style={{ position: "absolute", inset: 0, transform: `rotate(${angle}deg)` }}>
          <path d="M150 40 L215 220 L150 180 L85 220 Z" fill={C.ink} />
          <path d="M150 52 L204 206 L150 172 Z" fill="#ffffff22" />
        </svg>
      </div>
      <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 64, marginTop: 18, color: C.ink, letterSpacing: -2 }}>{dist >= 10 ? `~${Math.round(dist)} m` : `${dist.toFixed(1)} m`}</div>
      <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 28, color: heatT > 0.85 ? C.white : C.ink }}>{label}</div>
      <div style={{ position: "absolute", bottom: 60, left: 22, right: 22 }}>
        <Chunky bg={C.ink} fg={C.paper} pressAt={96}>
          ⚡ Flash Liam’s screen
        </Chunky>
      </div>
      <Tap x={195} y={758} at={96} />
    </AbsoluteFill>
  );
}

function FlashScreen() {
  const frame = useCurrentFrame();
  const on = frame > 100;
  const flip = on ? Math.floor((frame - 100) / 5) % 2 === 0 : false;
  return (
    <AbsoluteFill style={{ background: on ? (flip ? C.tomato : C.sunshine) : C.paper, alignItems: "center", justifyContent: "center", gap: 12 }}>
      {on ? (
        <>
          <Face who="ana" size={90} />
          <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 30, textAlign: "center", color: flip ? "#fff" : C.ink, padding: "0 24px", lineHeight: 1.05 }}>Ana is looking for you!</div>
        </>
      ) : (
        <div style={{ fontFamily: F.display, fontWeight: 800, fontSize: 22, color: C.greyDeep }}>Events</div>
      )}
    </AbsoluteFill>
  );
}

export function Find() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { vertical } = useLayout();
  const liam = sp(frame, fps, 92, { damping: 14 });
  return (
    <>
      <SceneFrame
        side="right"
        blob={C.sunshine}
        phoneShift={vertical ? 120 : 0}
        caption={<Caption step="10" kicker="Find My Vibe-Rater · UWB" lines={[["Hot,", "warmer…"], [{ hi: "found.", c: C.sunshine }]]} sub="The ultra-wideband chip gives an arrow and a distance. Or flash their screen across the room." at={4} />}
        phone={
          <Phone>
            <FindScreen />
          </Phone>
        }
        extra={
          hasLive("find") ? null : <div
            style={{
              position: "absolute",
              left: vertical ? 40 : 930,
              top: vertical ? 1180 : 520,
              transform: `translateX(${(1 - liam) * (vertical ? -500 : 300)}px) rotate(${-8 + (1 - liam) * 10}deg)`,
              opacity: liam,
              zIndex: 40,
            }}
          >
            <Phone scale={vertical ? 0.75 : 0.58}>
              <FlashScreen />
            </Phone>
            <div style={{ fontFamily: F.mono, fontWeight: 700, fontSize: 22, textAlign: "center", marginTop: 10 }}>Liam’s phone</div>
          </div>
        }
      />
      {[10, 34, 56, 74, 88, 100, 110, 118, 126, 132, 138, 143, 148].map((a, i) => (
        <Sfx key={a} at={a} src="tick" volume={0.15 + i * 0.03} />
      ))}
      <Sfx at={96} src="tick" volume={0.7} />
      <Sfx at={100} src="boop" volume={0.5} />
      <Sfx at={160} src="chime" volume={0.55} />
    </>
  );
}
