# Vibe-Rater: 3-minute live demo

**Setup:** one iPhone (the demo account, already signed in and synced) + the laptop on the projector. The laptop runs the server, the tunnel and Expo, and has three browser tabs and one terminal ready:

| Tab | What | Why |
|---|---|---|
| 1 | Maya's Stan store, on the Vibe Pass product | The front door |
| 2 | `/creator?key=<CREATOR_KEY>` (Maya's dashboard) | Drop the event, show perks and counts |
| 3 | `/stage` (projector, dark) | Live edges, unblur, feed |
| Terminal | Fallback `curl`s pre-typed (bottom of this file) | Every fallback is one Enter away |

**Cast (all real rows in the DB):** creator **Maya** (Maya Okoro), demo friend **Sarah** (already a connection; her number is a fake `+1555`, so her YES is played from the laptop), stranger **Liam** (seed, ~65 with you, shares *Perfect Days*, *Dune: Part Two* and Toronto Run Collective), event **"Vibe Night"**.

**Phone mirror:** if the room has no phone camera/mirroring, hold the phone up at the key beats (bump, snap, unblur) and narrate. The projector carries the rest.

> The judging slot is 4 minutes. This script is 3:00 so there's a minute for Q&A or a fallback.

---

## 0:00–0:15 · The hook

**Do:** Walk toward a judge holding the phone out.

**Say:**
> "Can I get your Vibe-Rater? … That's the whole product. You meet someone, you bump phones, and you see who *they* know that you'd actually click with. Then your friend vouches you in by text. Let me show you how a fan gets here, through a Stan creator."

**Projector:** Tab 3 `/stage`, the constellation idling.

**If it fails:** nothing to fail. Keep moving.

---

## 0:15–0:45 · Stan → text → app

**Do (pre-done at T-10 min, see checklist):** you already grabbed Maya's Vibe Pass with your own phone and email, so the "Reply VIBE" iMessage is sitting on the phone. On stage:
1. Show Tab 1 (Maya's Stan Vibe Pass) for two seconds.
2. On the phone, open Messages, reply **VIBE** to the welcome text.
3. The app link arrives in ~2–5 s. Tap it → `/get` → "Open Vibe-Rater".

**Say:**
> "Maya posts a story, a fan grabs her free Vibe Pass on Stan with name, phone and email. Zapier hits our webhook, and we text them over iMessage. Reply VIBE… and there's the link. They sign in with Google using the same email, and Maya is already their first connection."

**Projector:** Tab 1, then flip to Tab 3 (a new edge to Maya may land in the feed).

**If it fails:**
- *Zapier hasn't fired (it polls, 1–15 min):* run fallback **A** (posts the same lead straight to the webhook), then reply VIBE.
- *No link after VIBE within 10 s:* text **LINK** (always resends). Still nothing → say "the link's on its way," and just open the app from the home screen. Check `/api/dev/imessage` after the demo, not during.
- *iMessage dead entirely:* skip the texting, show the welcome text screenshot in your camera roll, open the app.

---

## 0:45–1:05 · Real data, private by design

**Do:** In the app, open the **Me** tab → **Receipt** (the Privacy Receipt).

**Say:**
> "This vibe is built from real data through Composio: 30 YouTube channels, plus Gmail *receipts*. We only read who emailed you, so Live Nation, Eventbrite and Ticketmaster become 'live music' and 'events.' No subjects, no bodies, nothing stored from Gmail. And this is everything the server keeps for matching: a 48-number vector and hashed items. The phone hashes every artist and channel, the server peppers it again. It knows *that* we match, never *why*."

**Projector:** Tab 3 stays up.

**If it fails:** receipt screen errors → show the Matches tab instead; the decoded "You both love…" line makes the same point.

> Honesty line if asked: "Spotify and YouTube taste is saved to your profile so re-syncs work. Matching only ever uses the vector and the hashes. Hashing a small vocabulary isn't encryption, so private set intersection is on the roadmap."

---

## 1:05–1:35 · Maya drops "Vibe Night"

**Do:**
1. Tab 2 (creator dashboard): title **Vibe Night** (pre-filled), keep "Only check in within 1.5 km of Stan HQ" ticked, photo perk "20% off my course" + Maya's Stan product link (pre-typed). **Drop it & text every fan**, then immediately **Add demo crowd** on the new event (checks in Sarah, Liam and the closest-vibe seeds).
2. Phone buzzes with the event text. Open the app → **Events** tab → **I'm here**.
3. The vibe radar fills: Liam headlines (~65%), shares *Perfect Days*, *Dune: Part Two*, Toronto Run Collective. The "👀 Someone at Vibe Night shares your vibe on…" nudge lands.

**Say:**
> "Maya drops an event. Every fan gets a text. At the venue I tap I'm here, and the radar shows everyone in the room, how well we vibe, and what we share. The best *new* person floats to the top: Liam. We both get a nudge. Now I've got a reason to walk up to him."

**Projector:** Tab 2 for the drop, then Tab 3.

**If it fails:**
- *Event text slow:* don't wait, open the Events tab directly; the event is already there.
- *Location prompt / outside radius:* **End** the event, drop it again with the Stan HQ box **unticked** (no location check), Add demo crowd, tap I'm here.
- *Radar empty:* you forgot **Add demo crowd**: click it on Tab 2, then pull down on the Events tab to refresh.

---

## 1:35–2:05 · Bump + 20-second snap → creator perk

**Do (one phone, so Liam is a dev stand-in):**
1. **Bump** tab → code `liam` → **Dev: practice bump with liam** (pre-armed at T-1 min if you like; it lasts 60 s).
2. Clink the phone against the judge's phone (or your palm). Haptic, PairMoment with Liam.
3. The 20 s camera opens: snap a selfie with the judge as "Liam." → **🎁 MAYA UNLOCKED · VIBE NIGHT: 20% off my course** → tap **Open it** (Stan product page).

**Say:**
> "Can I get your Vibe-Rater? Bump. We're connected, and the server paired us by its own clock, not our phones'. Now we both get 20 seconds for a photo. Optional, but it does three things: it saves the moment, it makes Liam a *warm* bridge for intros, and at Maya's event it unlocks her perk. That's a link straight to her Stan product. The meetup just sold something."

**Projector:** Tab 3: new edge animates in. Then Tab 2 for a second: "1 photo · 1 perk unlocked."

**If it fails:**
- *No second phone / judge won't bump:* that's the plan anyway; the stand-in pairs your one real bump.
- *Accelerometer doesn't trigger:* **Dev: simulate bump** (same server path).
- *Stand-in expired (60 s):* tap **Dev: practice bump with liam** again.
- *Camera permission or upload fails:* tap skip and say "the photo's optional, never a gate." Mention the perk from Tab 2's perk field.
- *Nothing pairs at all:* **Connect by code** → `liam`, then carry on.

---

## 2:05–2:40 · Blurred 2nd degree → vouch by text → unblur

**Do:**
1. **Matches** tab. Frosted 2nd-degree cards with scores and "You both love…" lines. Spin the 3D constellation once.
2. Pick the top frosted card that goes **via Sarah** → **Ask Sarah to vouch**.
3. On the laptop, play Sarah: run fallback **B** (`YES`). *(Sarah's number is a fake seed number, so her reply comes from the laptop. Say so if asked.)*
4. Within ~3 s the card unblurs on the phone with a celebration, and the intro text lands in your iMessage with the opener.

**Say:**
> "These are Sarah's people. I can see we'd click, and *what* we share, but not who they are or how Sarah knows them. One tap texts Sarah: 'Reply YES 7.' Sarah says yes… and there they are. We both get the intro by text, with an opener written from what we actually share, not 'you two should meet.'"

**Projector:** Tab 3: the node unblurs and the feed shows the vouch + intro.

**If it fails:**
- *Card doesn't unblur in 5 s:* the app polls every 3 s; give it one more beat. Still blurred → re-run **B** with the per-intro code from Sarah's vouch text in the `/stage` feed (e.g. `YES 7`).
- *Intro iMessage slow:* the unblur is the payoff; point at the projector feed ("intro sent").
- *Model slow or down:* openers fall back to a template automatically; nothing to do.

---

## 2:40–3:00 · Close

**Do:** Tab 2 (Maya's dashboard): live counts, plus the Audience DNA card if it landed.

**Say:**
> "For Maya, the funnel is: free lead magnet, IRL event, perk that sells her Stan product, and a picture of what her audience actually loves so she knows what to launch next. For fans, it's 'reach people through people you know,' starting with a bump. It works today, on real data, in this room. Next up: ultra-wideband Find My to walk you to your match, and moving the model onto the phone. Can I get your Vibe-Rater?"

**Projector:** Tab 2, then back to Tab 3 to end on the constellation.

**If it fails:** Audience DNA not there → stay on the event counts (here · photos · perks unlocked) and say the same line.

---

## Wi-Fi is flaky: what to do

- **Before you start:** laptop on your phone's hotspot *or* venue Wi-Fi, whichever passed the checklist; the phone talks to the laptop over the **USB cable** (link-local IP), so it doesn't need Wi-Fi for the app at all.
- **The DB hangs mid-demo:** the watchdog swaps the pool within ~10–15 s. Keep talking through the current beat; don't restart anything.
- **Tunnel dies:** only Zapier and the texted `/get` link need it. Use fallback A against `localhost`, and open the app from the home screen instead of the link.
- **iMessage can't send:** the server falls back to Twilio, then to simulated texts that show in the `/stage` feed. Narrate from the feed.
- **Everything is down:** play the backup video (≤ 2 min, the Devpost one) and talk over it.

---

## Fallback commands (pre-type these in the terminal)

Fill in the real values from `web/.env.local` and `stan-zapier.local.txt` before the demo. Don't put them on the projector.

**A. Stan lead without Zapier** (texts your phone the "Reply VIBE" welcome):

```bash
curl -s -X POST "http://localhost:3000/api/webhooks/stan?key=$STAN_WEBHOOK_SECRET" -H 'content-type: application/json' -d '{"name":"<your name>","phone":"<your phone>","email":"<the Google email on the demo account>","creator":"maya"}'
```

**B. Sarah vouches YES** (works while Twilio is unconfigured; with Twilio keys set it needs `ALLOW_DEV_REPLY=1`):

```bash
curl -s -X POST http://localhost:3000/api/dev/reply -H 'content-type: application/json' -d '{"from":"+15550177777","body":"YES"}'
```

**C. iMessage health check** (sends nothing, reads no content):

```bash
curl -s http://localhost:3000/api/dev/imessage
```
