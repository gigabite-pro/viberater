# Live clips to record for the demo video

Each clip shows up as a tilted **● LIVE · REAL PHONE** card next to the rebuilt screen in that scene, so viewers see
the animation *and* proof that it really works. The video length doesn't change. A clip you skip just doesn't appear.

**How to send them:** AirDrop to the Mac and drop them in `video/live-raw/`, named with the number below
(e.g. `10-find-my.mov`). Any length or format is fine; I trim, speed up, convert and place them. Raw is better than edited.

## Before you record (once)

- **Run the demo reset:** `npx tsx scripts/demo-ready.mts --reset` (live Maya event "HackAI x Stan meetup", you + Aarav checked in, nothing between you two yet, so the bump is a fresh match).
- **Fill the room with dummy people:** open `/creator?key=…` on the laptop (never on camera) → on the live event tap **Add demo crowd**. It checks in ~8 seed people (fake +1555 numbers, never texted) picked to vibe with you, so the radar and pods aren't empty.
- **Phone 2 = Aarav's account.** Both phones on the Release build (§33), brightness max, **Focus / Do Not Disturb on** so no other notifications pop in.
- **Hide private stuff:** this video goes public on YouTube/Devpost.
  - Save the relay's number as a contact named **Vibe-Rater**, so Messages shows a name instead of a number.
  - Don't show your email or phone on the Stan form: type it before you start recording, or use a test identity.
  - Never show the laptop URL bar on `/creator?key=…` (crop it, or use the app's creator mode), and never the relay Terminal or `.env` files.
  - Anyone else's face in a camera shot needs their OK.
- **Screen recordings:** Control Center → Screen Recording, portrait, mic off. Start 1–2 s before the action and stop 1–2 s after it.
- **Camera clips:** the *other* phone or a teammate films in **portrait, 4K 30 fps**, steady, phones' screens readable. Good light; avoid the projector glare.

## Shot list (priority: ★★★ must-have · ★★ good · ★ nice)

| # | File name | Scene in the video | What to capture | How | Length |
|---|---|---|---|---|---|
| 01 | `01-ig-story` | IG story | Maya's story with "Comment VIBE for my Vibe Pass", then commenting **VIBE** | screen rec (fan phone) | 4–6 s · ★ |
| 02 | `02-stan-dm` | Stan lead magnet | Stan's auto-DM arriving with the Vibe Pass link, tap it | screen rec | 3–5 s · ★★ |
| 03 | `03-vibe-pass` | Vibe Pass form | Stan page: name filled, type the artist answer (**Fred again..** or yours), tap the button, success | screen rec | 5–8 s · ★★ |
| 04 | `04-imessage` | iMessage hook | The "N people in Maya's crew are into … · ticket #…" text arriving, you reply **VIBE**, the link text arrives (~2–5 s) | screen rec | 8–15 s · ★★★ |
| 05 | `05-get-teaser` | Teaser page | Tap the link → `/get` with blurred matches + ticket → scroll → **See who · open Vibe-Rater** | screen rec | 4–6 s · ★★★ |
| 06 | `06-sync-receipt` | Sign in + sync + receipt | Continue with Google → plug in feeds → **Sync my vibe** → Privacy Receipt (48 numbers) | screen rec | 8–20 s · ★★ |
| 08 | `08-vibe-map` | 2nd-degree + vibe map | People tab: drag-spin the 3D map, scroll the blurred friends-of-friends cards with scores | screen rec | 4–6 s · ★★★ |
| 09 | `09-event-radar` | Vibe Lure + radar | Events tab: the live event card → **I'm here** → radar fills with Aarav + the dummy crowd (+ the 👀 nudge if it lands) | screen rec | 5–10 s · ★★★ |
| 10 | `10-find-my` | Find My Vibe-Rater | **Camera:** you walk toward Aarav holding Find (arrow + metres dropping, screen heating up), then tap **Flash Aarav's screen** and Aarav's phone lights up across the room | camera, portrait | 8–15 s · ★★★ |
| 11 | `11-bump` | Bump + photo + perk | **Camera:** two phones clink → "Connected!" on both → 20-second selfie → polaroid → 🎁 perk card | camera, portrait | 10–20 s · ★★★ |
| 12 | `12-pod-time` | Vibe Pods | Tap **Pod time!** on `/creator` (laptop, off camera), then your phone + Aarav's flash their pod colours (hold them up together) | camera, landscape | 4–6 s · ★★ |
| 13 | `13-vouch-unblur` | Vouch + unblur | Matches: **Ask … to vouch** → (bridge says YES) → card unblurs + intro text arrives | screen rec | 6–15 s · ★★★ |
| 14 | `14-projector` | Projector | `/stage` on the big screen as a bump lands (new edge + photo on the wall), filmed from the room | camera, landscape | 4–8 s · ★★ |
| 15 | `15-creator` | Creator side | App creator mode: event stats → Audience DNA → Launch next on Stan → Stanley ideas (scroll) | screen rec | 5–8 s · ★★ |

No clips needed for the Vibe Score, UGC, architecture and outro scenes (they're explainers).

**If time is short, record only the ★★★ ones:** 04, 05, 08, 09, 10, 11, 13. That covers the whole IRL loop.

## Notes per clip

- **04 / 05:** the text links point at production (`viberater-three.vercel.app`). Trigger a fresh lead with your own number (Zapier, or fallback **A** in `submission/demo-script.md` against the Vercel URL) right before recording so the flow is real end to end.
- **10 Find:** UWB needs both phones on Find/the app with the other person checked in. Walking from ~10 m away reads best on camera. If UWB doesn't lock, the GPS version still shows the arrow + hot/cold.
- **11 Bump:** do 2–3 takes; I'll pick the cleanest. The demo reset makes each take a brand-new match (`--reset` between takes).
- **13 Vouch:** the bridge must be a real friend with a reachable phone (Sarah is a +1555 seed, so her YES can't come from a phone). If that's awkward, record just your phone: tap **Ask to vouch**, then cut to the unblur and the intro text.
- **12 / 14:** landscape is fine for these two; everything else portrait.
