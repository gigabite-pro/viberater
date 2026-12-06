import React from "react";
import { AbsoluteFill, Html5Audio, interpolate, staticFile } from "remotion";
import { TransitionSeries, linearTiming, springTiming } from "@remotion/transitions";
import { slide } from "@remotion/transitions/slide";
import { wipe } from "@remotion/transitions/wipe";
import { fade } from "@remotion/transitions/fade";
import { LayoutCtx } from "./ui/kit";
import { SCENES, TRANSITION, sceneStarts } from "./timeline";
import { LiveHero, LiveInset, liveFor } from "./live";
import { HeroCtx } from "./ui/kit";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const presentation = (kind: string): any => {
  switch (kind) {
    case "slide-left":
      return slide({ direction: "from-right" });
    case "slide-right":
      return slide({ direction: "from-left" });
    case "slide-up":
      return slide({ direction: "from-bottom" });
    case "wipe":
      return wipe({ direction: "from-left" });
    case "wipe-up":
      return wipe({ direction: "from-bottom" });
    default:
      return fade();
  }
};

// Music: the track is written so music time = video time + 0.5 s (cuts land on beats).
const MUSIC_TRIM = 15;
const BASE = 0.64;

function musicVolume(f: number) {
  // duck under the key moments (local windows defined per scene in timeline.ts)
  const starts = sceneStarts();
  let duck = 1;
  SCENES.forEach((s, i) => {
    for (const [a, b, depth] of s.duck ?? []) {
      const ga = starts[i] + a;
      const gb = starts[i] + b;
      const v = interpolate(f, [ga - 8, ga, gb, gb + 10], [1, depth, depth, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
      duck = Math.min(duck, v);
    }
  });
  return BASE * duck;
}

export function Video({ vertical }: { vertical?: boolean }) {
  return (
    <LayoutCtx.Provider value={{ vertical: !!vertical }}>
      <AbsoluteFill style={{ background: "#FAF7F0" }}>
        <TransitionSeries>
          {SCENES.map((s, i) => (
            <React.Fragment key={s.id}>
              {i > 0 ? (
                <TransitionSeries.Transition
                  presentation={presentation(s.enter ?? "slide-left")}
                  timing={s.enter === "fade" ? linearTiming({ durationInFrames: TRANSITION }) : springTiming({ durationInFrames: TRANSITION, config: { damping: 200 } })}
                />
              ) : null}
              <TransitionSeries.Sequence durationInFrames={s.dur}>
                {(() => {
                  const slots = liveFor(s.id);
                  const hero = slots.find((x) => (x.mode ?? "hero") === "hero");
                  return (
                    <>
                      <HeroCtx.Provider value={hero ? (ps: number) => <LiveHero slot={hero} ps={ps} /> : null}>
                        <s.C />
                      </HeroCtx.Provider>
                      {slots.filter((x) => x.mode === "inset").map((slot, k) => (
                        <LiveInset key={k} slot={slot} />
                      ))}
                    </>
                  );
                })()}
              </TransitionSeries.Sequence>
            </React.Fragment>
          ))}
        </TransitionSeries>
        <Html5Audio src={staticFile("music.wav")} trimBefore={MUSIC_TRIM} volume={musicVolume} />
      </AbsoluteFill>
    </LayoutCtx.Provider>
  );
}
