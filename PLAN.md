# Vibe-Rater — Final Build Plan (HackAI x Stan)

**Status:** It's Sat Dec 5, 11:40am. Devpost is due **Sun Dec 6, 5:00pm**, which leaves about 29 hours, or roughly 20 working hours after sleep. The repo is empty.
**What judges reward:** Works live 35% · Fits theme 30% · Keeps going Monday 20% · Simplicity/creativity/design 15%.

---

## 1. The one-sentence pitch

> **"Can I get your Vibe-Rater?"** You bump phones with someone you meet. Vibe-Rater then shows you who *they* know that you'd click with. One tap asks your friend to vouch you in, and they say YES by text. For creators, Stan turns a free lead magnet into a real-life community that finds each other in the room.

The theme is "reach people through those you already know," and the spine of the product is the **bump, then the blurred 2nd-degree match, then the friend vouches by SMS, then the match unblurs and you're introduced**. Every hour of building should go toward making that loop flawless. Everything else is decoration.

---

## 2. What we are building (scope locked)

### P0 — Must work live (target: done by Sat ~11pm)

1. **Stan entry point.** Set up a real Stan Store free lead magnet called "Vibe Pass." The thank-you or redirect link goes to `viberater.app/join?creator=X`, which takes name, phone, and IG handle. Stan's Zapier "New Customer" webhook is a nice-to-have. Ask the Stan staff on-site whether the Zapier trigger exists. If it doesn't, the redirect link is enough.
2. **Sync My Vibe onboarding (privacy-minded).** Users connect Spotify and YouTube through Composio. Spotify artist genres map to the 48 interests through a lookup table first. The long tail (YouTube channel names, unknown genres) goes to the **Claude API** (`claude-opus-5-5`, low effort, schema-constrained JSON) through a server route that **never stores or logs the raw data**. The phone turns the picks into a **48-dimension Vibe Vector** and hashes the user's **rare items** before upload. Only the vector and hashed items are stored, and a "Privacy Receipt" screen shows exactly those bytes. There's also a **manual fallback**: pick 5 tags or artists, so nobody gets blocked by OAuth. **Later:** the same two calls (interests and opener) swap to Qwen3-1.7B on the phone via llama.rn, which brings back the airplane-mode demo.
3. **Tap to Vibe bump (Expo app).** An accelerometer spike (gForce > 2.2) sends `POST /api/bump`. The server pairs two bumps using **server receive time** (±1.5s, the same event or lure, and coarse location). It then creates a 1st-degree edge. Haptics and a chime fire on both phones, and the new edge animates on the projector. If the bump fails, there's a backup: a QR code or a `/tap/[username]` link.
4. **Vibe Score.** The server computes it in pgvector: cosine similarity between Vibe Vectors (`<=>`), stretched so typical matches spread out, plus a rarity bonus for shared **hashes**. The server learns *that* two people match, not *why*. The **phone decodes** the shared hashes back into names ("you both love Kaytranada") and writes the intro opener with the model on the phone. "Vibe Pending" appears when a user has no data.
5. **Blurred 2nd-degree graph.** In the user's app view, `You → Sarah → Marcus` shows Marcus frosted, with only the score and his shared hooks visible. The rule is that we never show why Sarah knows Marcus.
6. **Warm-intro concierge (Twilio).** "Request Intro" starts an SMS state machine: `PENDING_BRIDGE → APPROVED → INTRO_SENT`. Sarah replies YES. Supabase Realtime then unblurs Marcus on the phone and on the projector, and the system sends a **group text** with an opener the requester's phone wrote, based on what Marcus and the requester actually share.
7. **Stage projector page.** This is a Next.js page showing a `react-force-graph-2d` constellation on a dark Ink `#111111` canvas. It shows live edges, unblur animations, and a live feed of events.

### P1 — The creator story and polish (Sun morning)

8. **Creator Vibe Lure.** The creator drops a timed lure with a place and time. The system texts the top-matched community members within 1–2 degrees. When someone arrives (foreground `expo-location`, 150m radius), they get a ping like "You're here — 5 matches in the room, including Marcus (via Sarah, 91%)."
9. **Creator dashboard card.** "Audience DNA" shows the top shared tags across the creator's community and suggests the next Stan product to launch. It also includes **one** "Off-Camera Niche" card. This is the Best for Creators story.
10. **Vibe-Rater Roulette.** One button finds a 4-person group at the lure, with high pairwise scores and at least one trust path among them. The match fires a group text.
11. **Design pass.** This covers the Ink/Paper/Hot Tomato/Sunshine palette, Bricolage Grotesque and JetBrains Mono, a NumberFlow score ticker, `expo-blur` unblur, and the Wallet-style Vibe Pass card with tilt.
12. **Projector leaderboard.** Shows Top Connectors and Highest Vibe Duo.

13. **Find My Vibe-Rater (kept).** This uses Apple's **Nearby Interaction** (the UWB chip), which gives real distance and direction between two iPhones. Once an intro is approved, the two phones swap connection tokens through Supabase. It needs a small Swift Expo module (about 3–4 hours). The screen shows a big arrow and distance in JetBrains Mono. The background heats up from Paper to Sunshine to Tomato, and Geiger-counter haptics speed up as you get close. **Fallback:** BLE signal-strength hot/cold with no arrow. Test early whether direction needs camera assistance on newer iPhones. It needs two iPhones 11+ (not an SE).

### P2 — Only if P0 and P1 are rock solid

14. Gmail receipt parsing and Strava.
15. A 24h reminder cron.

### Cut → "Roadmap" slide (say it, don't build it)

- **AR room HUD.** Dropped for good.
- **Private set intersection** between phones. This would add real cryptographic matching on top of hashing.
- **Vapi voice vouch.**
- **MultipeerConnectivity.**
- **Dual-camera proximity selfie.**
- **Beli, Hevy, Canvas, Letterboxd, Duolingo, and Trakt parsers.**
- **SetDM integration.** The `GET /api/vibe-context` endpoint can be stubbed and shown as an API, but that's all.
- **Brand/agency marketplace.**

---

## 3. Known risks — verify in the first 2 hours

| Risk | Why | Mitigation |
|---|---|---|
| Google restricted scopes (`gmail.readonly`) | Unverified apps are limited to listed test users and show a scary consent screen | Use **YouTube scope only** for the live demo, and leave Gmail as P2 |
| Spotify dev mode | Only allowlisted users (around 25) can log in | Pre-add the team and demo accounts, and keep the manual tag fallback |
| Composio | Each toolkit (Spotify, YouTube) must be confirmed to work end to end | Test both in hour 1, and fall back to direct OAuth if one is flaky |
| Twilio | Trial accounts only text verified numbers and add a prefix. US numbers need A2P registration | Upgrade the account and buy a **Canadian** number. Verify all demo phones |
| Bump pairing | Clock skew, indoor GPS drift, and false spikes | Pair on server time within the same event scope, require a spike on both phones, and keep the QR fallback |
| Demo Wi-Fi | Realtime and SMS depend on the network | Keep a phone hotspot ready, and record a backup demo video Sunday morning |
| Expo for judges | Judges won't have the app installed | Judges use the `/tap/[username]` web flow. The app is for the team's demo phones |
| Dev build required | llama.rn and Nearby Interaction don't run in Expo Go | Use `npx expo run:ios --device` with a free Personal Team (already works on the iPhone 17 Pro). Keep under 3 apps installed. **Rebuild Sunday morning** because of the 7-day expiry |
| Model file is ~1.1GB | Venue Wi-Fi | Load it onto demo phones ahead of time. Keep Qwen3-0.6B as the fallback for older phones |
| Privacy claim | Hashing a small, guessable list is not encryption | The pitch line is "raw data is never stored and never analyzed off your phone; the server knows *that* you match, not *why*." PSI is on the roadmap |

---

## 4. Architecture

- **Mobile:** Expo **dev build**, using expo-sensors, expo-haptics, expo-location, expo-blur, expo-av, Reanimated, **llama.rn** (Qwen3-1.7B, 4-bit GGUF), and a custom **Nearby Interaction** Swift module.
- **Web:** Next.js (App Router) on Vercel. It hosts `/join`, `/tap/[username]`, `/creator`, `/stage` (the projector), and the API routes.
- **Data:** Supabase (Postgres, **pgvector `vector(48)`** with no index needed at this scale, Realtime). There's no separate vector database.
- **AI (for now):** the **Claude API** (`claude-opus-5-5`, low effort, structured JSON output) behind two server routes, `POST /api/llm/interests` and `POST /api/llm/opener`. The routes are stateless and never log inputs. If the API fails, the app falls back to the genre lookup and a template opener. **Later:** move both calls on-device (Qwen3 via llama.rn) behind the same interface.
- **Integrations:** Composio (Spotify, YouTube) through a pass-through backend proxy that stores nothing, Twilio SMS webhooks, and a Stan lead magnet with an optional Zapier webhook.

**Design system ("Duolingo energy, not vibe-coded"):**

- **Colors:** Ink `#111111` on Paper `#FAF7F0`. **Hot Tomato `#FF4F1F`** is the single accent, and **Sunshine `#FFC93C`** is the warm level. The score scale runs grey, then yellow, then tomato, and the Find My heat uses the same colors. **No purple.**
- **Components:** chunky press-down buttons (2px ink border with a solid offset shadow that sinks on press), bouncy springs, haptics on every win, and celebration screens.
- **Mascot:** **Puck**, a round radar puck with eyes. He thinks during inference, cheers on a hot match, and looks sad when a bump misses.
- **Type:** Bricolage Grotesque, plus JetBrains Mono for scores and distances.
- **Copy:** written with personality.
- **Banned:** gradient text, glassmorphism everywhere, default shadcn or Lucide looks, and emoji headers. Frost is allowed **only** for blurred 2nd-degree people.

**Tables:**

- `users`: id, name, phone, ig, tags[], entities[], embedding, share_connections, creator_id
- `edges`: a, b, source (bump/seed/stan), created_at
- `bumps`: user_id, server_ts, lat, lng, event_id
- `intros`: requester, bridge, target, state, opener
- `lures`: creator_id, title, lat, lng, starts_at, ends_at
- `checkins`: user_id, lure_id, at

**API routes:**

- `POST /api/bump`
- `POST /api/sync` (ingest, tag, embed)
- `GET /api/graph?user=`
- `POST /api/intro`
- `POST /api/twilio/inbound`
- `POST /api/lures`
- `POST /api/checkin`
- `POST /api/roulette`
- `POST /api/webhooks/stan`
- `GET /api/vibe-context` (stub)

**Seed data:** About 40 realistic fake Toronto profiles plus the team. Also **onboard real hackers in the room this weekend**. A real graph is the strongest "keeps going Monday" proof, and it gives us Build-In-Public content.

---

## 5. Timeline (assumes a team of up to 3)

| When | Goal |
|---|---|
| Sat 12–2pm | Repo, Supabase schema, Vercel and Expo skeletons. Verify Composio, Twilio, and Spotify (risks table). Set up the Stan lead magnet |
| Sat 2–7pm | Sync pipeline + scoring · bump pairing + haptics · projector graph |
| Sat 7–11pm | 2nd-degree blur + intro SMS state machine + realtime unblur. **Run the P0 loop end to end on real phones** |
| Sat 11pm–Sun 3am | Seed data, bug-fix, onboard other hackers. Sleep in shifts |
| Sun 8am–12pm | P1: lures + arrival ping, creator dashboard, Roulette, design pass |
| Sun 12–2pm | Feature freeze. Run the demo 5×, record the backup video |
| Sun 2–4:30pm | 2-min Devpost video, write-up, final Build-In-Public post. **Submit by 4:30** |
| Sun 5:30pm | Live demo |

**Suggested roles:** (A) Expo app (bump, haptics, blur, lure check-in) · (B) backend (Supabase, scoring, Twilio, Composio) · (C) projector page, design system, Stan setup, video, and Build-In-Public posts every 3–4 hours.

---

## 6. The 4-minute demo

1. **(0:00) Hook.** "Can I get your Vibe-Rater?" A teammate walks up to a judge.
2. **(0:20) Stan funnel.** A fan claims a creator's free Vibe Pass on Stan, taps Sync My Vibe, and their fingerprint appears.
3. **(0:50) Bump.** You and Sarah clink phones. Both buzz, and a new edge lands on the projector.
4. **(1:20) Blurred match.** Marcus shows up frosted at 91% via Sarah, with shared hooks visible but no identity.
5. **(1:50) Vouch.** You tap "Request Intro." Sarah's phone gets the text, she replies YES, Marcus unblurs on the big screen, and the group text arrives with a specific opener.
6. **(2:40) Creator view.** A Vibe Lure goes out and someone gets an arrival ping. The Audience DNA card shows what the creator should launch next on Stan.
7. **(3:20) Close.** "Works today, with real people in this room." Show the number of real users and edges from the weekend, then a quick roadmap (radar, SetDM follow-ups, brands).

**Prize targets:** 1st place · Best for Creators (lures + Stan funnel + Audience DNA) · Best Design · Build-In-Public (post throughout).
