# Vibe-Rater product video

A ~117 s product video (1920×1080, 30 fps) plus a vertical 1080×1920 cut, made with [Remotion](https://remotion.dev).
Every screen is rebuilt as a React component in the app's style (paper/ink, tomato + sunshine, chunky borders,
Bricolage Grotesque + JetBrains Mono, Puck). No screen recordings, photos or real personal data: people are
illustrated, phone numbers use the fictional 555 range, emails use example.com.

This folder is standalone: it is **not** an npm workspace of the repo, and `node_modules/`, `out/` and the
generated `public/music.wav` are gitignored.

## Render

```bash
cd video
npm install
npm run music            # synthesizes public/music.wav + public/sfx/*.wav (~3 s, no downloads)
npm run render           # out/viberater-1080p.mp4
npm run render:vertical  # out/viberater-vertical.mp4
npm run studio           # live preview / scrubbing in the browser
```

Spot-check frames without a full render: `node scripts/stills.mjs <outDir> VibeRater 120 900 2500` (half-size JPEGs).

## Layout

| Path | What |
|---|---|
| `src/timeline.ts` | Scene order, durations (frames), transitions, music-duck windows. Change timing here. |
| `src/Video.tsx` | `TransitionSeries` of scenes + the music track with ducking. |
| `src/ui/kit.tsx` | Phone mockup, chunky button/card, faces, Puck, tap ripple, kinetic captions, `SceneFrame` (horizontal vs vertical layout). |
| `src/scenes/s01_story.tsx` | Cold open, IG story, Stan auto-DM, Vibe Pass form, iMessage. |
| `src/scenes/s02_app.tsx` | `/get` teaser, Google sign-in + sync + Privacy Receipt, vibe map, event + radar, Find My. |
| `src/scenes/s03_irl.tsx` | Bump + 20 s photo + perk, Pod time, vouch → unblur, projector, creator dashboard, outro. |
| `src/scenes/s04_ugc.tsx` | Brands + UGC: a brand sees tech creator Jules cooks every evening, sends a cook × tech brief. |
| `src/scenes/s05_algo.tsx` | "How the Vibe Score works": centered-cosine similarity → Base, rare shared items → Rarity, = score. Numbers follow `shared/src/score.ts` (Ana × Emma = 63.1 + 17.6 = 81); update both together if the formula changes. |
| `scripts/make-audio.mjs` | The original soundtrack (120 BPM, C major / A minor) and UI sound effects, synthesized in code. |
| `public/sfx/{boop,chime,shutter,tick}.wav` | The app's own sounds, copied from `app/assets/sounds`. |
| `public/fonts/` | Bricolage Grotesque + JetBrains Mono (OFL), copied from the app's Expo font packages. |

## Live clips

Real recordings appear as "● LIVE · REAL PHONE" insets next to the rebuilt screens. What to record: `LIVE-CLIPS.md`.
Put raw files in `live-raw/` (`NN-name.mov`), run `scripts/prep-live.sh` (H.264, no audio → `public/live/`), then
tune each slot's timing/trim/speed/position in `src/live.tsx` and re-render. Missing clips render nothing.
`live-raw/` and `public/live/` are gitignored (raw footage can show personal info).

## Music sync

The track starts 0.5 s into `music.wav` (`MUSIC_TRIM` in `Video.tsx`), so every scene cut (all durations are
multiples of 15 frames = one beat) lands on a beat and the first drop hits as scene 1 starts. Three bar numbers in
`make-audio.mjs` are tied to the timeline: `BREAK` (drums drop while Sarah is asked to vouch), `DROP` (the unblur),
`HIT` (outro logo). If you change scene durations, recompute those (bar = 2 s of music = video seconds + 0.5)
and re-run `npm run music`.
