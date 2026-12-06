# Vibe-Rater — Full Handoff Context

Paste this file plus `PLAN.md` into a new Claude session. `PLAN.md` has the detailed scope, risks, architecture, timeline, and demo script. This file covers the background and every decision made so far.

---

## 1. Hackathon: HackAI x Stan (Toronto)

- **When/where:** Dec 4–6, 2026, at Stan HQ, 100 Queens Quay E, Toronto. About 60 builders, teams of up to 3. **I'm solo.**
- **Rules:** nothing can be built before midnight Friday (Dec 4→5). Submit on **Devpost by 5:00pm Sun Dec 6**. Submissions need a horizontal video of 2 minutes or less on YouTube (unlisted is fine), X, LinkedIn, or Instagram.
- **Sunday schedule:**
  - 5:30–7pm: 4-minute live demos in judging rooms
  - 7:30pm: top 6 finalists pitch again (4 minutes each)
  - 8:30pm: closing ceremony
- **Theme:** "Make a software or tool that enables you to reach people through those you already know." The organizers want creative solutions, "not simple connector apps," and want people to leverage IRL opportunities in any niche. Their examples:
  1. A student trying to join a club: find who you know who can get you to the right person, plus shared context and talking points.
  2. At an event: scan the guest list, see who you already know there, and who could introduce you to your target.
- **Judging:**

  | Criterion | Weight |
  |---|---|
  | Works live | 35% |
  | Fits theme | 30% |
  | Keeps going (could keep working on it Monday) | 20% |
  | Simplicity and creativity/design | 15% |

  → Prioritize a reliable live demo plus a tight theme fit.
- **Prizes (CAD):**
  - 1st place: $15,000
  - **Build-In-Public:** $5,000. Post about the build all weekend; the final post must go up before judging.
  - $1,000 each: Best Design, Best for Community, Best for Creators.
  - Hiring opportunities are also mentioned.
- **About Stan (stan.store):** a link-in-bio creator store where creators sell digital products, courses, coaching, memberships, and event bookings. CEO and founder is John Hu, with offices in Toronto and LA. Stan says creators have earned over $550M on the platform. Its AI product is **Stanley**, an "AI Head of Content" that's available over iMessage. Stan's mission is helping creators work for themselves.
- **Links:** https://hackai-toronto.devpost.com/ · https://hackai.ca/ · https://luma.com/hackaistan

## 2. The project: Vibe-Rater

**The hook:** "Can I get your Vibe-Rater?" You bump iPhones with someone you meet. Vibe-Rater shows the people *they* know that you'd click with, as blurred 2nd-degree matches with a Vibe Score. "Request Intro" texts the mutual friend. When they reply YES, the match unblurs live on the projector and a group text goes out with a specific opener.

The Stan angle: a creator's free Stan "Vibe Pass" lead magnet is how fans enter. Creators drop IRL "Vibe Lures" (Pokémon GO-style events), and an "Audience DNA" card suggests what the creator should launch next on Stan.

**Core loop (P0, must be flawless):** Stan lead magnet → Sync My Vibe → bump → blurred 2nd-degree match → SMS vouch → unblur and group text → projector.

## 3. Decisions locked in this session

1. **Scope cuts:** the AR room HUD is cut for good. Also cut: Vapi voice, MultipeerConnectivity, the dual-camera selfie, the Beli/Hevy/Canvas/Letterboxd/Duolingo/Trakt parsers, the brand marketplace, and SetDM. `GET /api/vibe-context` stays as a stub plus a roadmap slide.
2. **Find My Vibe-Rater is KEPT (P1).** It uses Apple **Nearby Interaction** (the ultra-wideband chip) for real distance and direction.
   - After an intro is approved, the two phones exchange discovery tokens through Supabase.
   - It needs a small custom Swift Expo module.
   - The fallback is Bluetooth signal-strength hot/cold with no arrow.
   - It needs two iPhones 11 or newer, not an SE. Test whether direction needs camera assistance on newer iPhones.
3. **Privacy architecture (inference on the device):**
   - **Composio** pulls Spotify and YouTube data. The backend is a **pass-through proxy that never stores or logs raw data**. The Composio API key can't ship inside the app.
   - A model **on the phone** turns the raw data into two things:
     - a **48-dimension Vibe Vector**: scores over a fixed list of interests;
     - **rare items** (artists, channels), which the phone hashes before upload.
   - **Uploaded:** only the vector, the hashed items, and hashed contact numbers. A "Privacy Receipt" screen shows exactly those bytes.
   - **Server:** scores matches with pgvector cosine similarity plus a rarity bonus on shared hashes. It knows *that* two people match, not *why*.
   - **Phone:** decodes the shared hashes back into names ("you both love Kaytranada") and writes the intro opener with the model, then sends it through Twilio.
   - **Honest caveat:** hashing a small, guessable vocabulary is data minimization, not encryption. The pitch line is "raw data is never stored and never analyzed off your phone." Private set intersection goes on the roadmap.
   - **Demo moment:** switch on airplane mode during inference.
4. **Model:** **Qwen3-1.7B**, Apache 2.0, 4-bit (`Qwen3-1.7B-Q4_K_M.gguf`, about 1.1GB), run through **llama.rn** (llama.cpp for React Native).
   - Turn thinking mode off (`/no_think`).
   - Force JSON-schema or grammar-constrained output.
   - Qwen3-0.6B is the fallback. Qwen3-4B is possible on the iPhone 17 Pro.
   - Expect about 5–10 seconds per profile.
   - Load the model onto the demo phone ahead of time; don't download it at the venue. A plan option: the app downloads it on first launch from `EXPO_PUBLIC_MODEL_URL`, which can be a server on the Mac over the local network.
   - There's **no OpenAI** or cloud inference at all.
5. **Database:** Supabase Postgres plus **pgvector `vector(48)`** and Realtime. There's no separate vector database, and no index is needed at this scale.
6. **Mobile build:**
   - llama.rn and Nearby Interaction need an **Expo dev build**; Expo Go won't work.
   - The user has a free Apple Personal Team that has already worked on their **iPhone 17 Pro** (Developer Mode is on).
   - Build with `npx expo prebuild` and `npx expo run:ios --device`.
   - Limits: at most 3 apps installed, and each build **expires after 7 days**, so rebuild Sunday morning.
   - Judges and other hackers use the `/tap/[username]` web flow instead of installing the app.
7. **Design ("Duolingo energy, professional and quirky, NOT vibe-coded"):**
   - Colors: Ink `#111111` on Paper `#FAF7F0`. **Hot Tomato `#FF4F1F`** is the single accent, and **Sunshine `#FFC93C`** is the warm level.
   - The score scale runs grey → yellow → tomato, and the Find My screen heats up the same way as you get closer.
   - **NO PURPLE.**
   - Components: chunky press-down buttons (2px ink border plus a solid offset shadow that sinks on press), bouncy springs, haptics on every win, celebration screens.
   - Mascot: **Puck**, a round radar puck with eyes. He thinks during inference, cheers on a hot match, and looks sad when a bump misses.
   - Fonts: **Bricolage Grotesque**, plus **JetBrains Mono** for scores and distances.
   - Copy with personality.
   - Banned: gradient text, glassmorphism everywhere, default shadcn or Lucide looks, emoji headers. Frost is allowed only for blurred 2nd-degree people.
8. **Repo:** monorepo with `/app` (Expo), `/web` (Next.js App Router on Vercel: site, API routes, `/stage` projector), `/shared` (interest list, scoring, hashing), and `/supabase` (schema, seed).
9. **Git:** repo is https://github.com/gigabite-pro/viberater.git.
   - **Never add Claude as author or co-author** ("Co-Authored-By" trailers included). The user commits and pushes as themselves.
   - Local git is initialized on `main` with `origin` set. `.gitignore` and `PLAN.md` are staged, with **no commits yet**.

## 4. Technical notes worth keeping

- **Bump pairing:** use **server receive time** (±1.5s) within the same event scope and coarse location. Don't trust phone clocks or indoor GPS (25m is too tight). Require an accelerometer spike on both phones (gForce > 2.2). Keep a QR or link fallback.
- **Vibe Score formula:**
  - **Current version (retuned Sat Dec 5 ~5pm on the Supabase data; the code is `shared/src/score.ts`):**
  - `t = clamp((S + 0.45) / 1.45, 0, 1) ^ 0.65`. S is the centered cosine. The power curve lifts the middle of the range.
  - `Base = t * 88 * K`, with `K = 1 - 0.25 * (1 - confidence)`
  - Each shared hash is worth `min(9, 2.5 * log2(N_total / N_with_it))`. Rarest first, each further item counts ×0.6 less: `Rarity = min(18, Σ item_i * 0.6^i)`.
  - `Score = min(99, round(Base + Rarity + 3 if same venue))`
  - On 43 users (903 pairs): median pair 35, typical best match 89 (p90 97, only 2 users at 98+). A broad real profile's best match moved from 73 to 78. One rare shared artist is worth ~9 points and four ~18. The old linear map from [-1, 1] squashed real profiles (median similarity is -0.10), and the old rarity cap saturated after one shared item.
  - "Vibe Pending" shows when a user has no data. Since there's now one vector, K is basically a data-confidence factor.
- **Intro state machine:** `PENDING_BRIDGE → APPROVED → INTRO_SENT` (plus DECLINED), driven by a Twilio inbound webhook that reads YES or NO.
- **Planned API routes:**
  - `POST /api/bump`
  - `POST /api/sync/fetch` (Composio pass-through)
  - `POST /api/profile` (vector and hash upload)
  - `GET /api/graph?user=`
  - `POST /api/intro`
  - `POST /api/twilio/inbound`
  - `POST /api/lures`
  - `POST /api/checkin`
  - `POST /api/roulette`
  - `POST /api/webhooks/stan`
  - `GET /api/vibe-context` (stub)
- **Tables:**
  - `users`: id, name, phone, ig, tags[], hashed entities, `vibe vector(48)`, share_connections, creator_id
  - `edges`: a, b, source (bump/seed/stan/contact), created_at
  - `bumps`: user_id, server_ts, lat, lng, event_id
  - `intros`: requester, bridge, target, state, opener
  - `lures`: creator_id, title, lat, lng, starts_at, ends_at
  - `checkins`: user_id, lure_id, at
- **Seed data:** about 40 realistic Toronto profiles plus real hackers onboarded at the venue. A real graph is the strongest "keeps going Monday" proof and gives Build-In-Public content.
- **Gmail:** `gmail.readonly` is a restricted Google scope, so leave it out of the live demo (P2). Spotify dev mode only lets in about 25 allowlisted users.
- **Twilio:** upgrade the account and buy a Canadian number, because trial accounts only text verified numbers.

## 5. Account setup the user is doing now

- **Supabase:** Canada (Central) region. Copy the project URL, the anon/publishable key, and the service_role/secret key.
- **Twilio:** upgrade the account and buy a Canadian SMS number (416/647). Copy the SID, auth token, and number. Later, set the inbound webhook to `/api/twilio/inbound`.
- **Composio:** an API key plus auth configs for Spotify and YouTube. If Spotify has no Composio-managed auth, create a Spotify developer app with Composio's redirect URI and add your email under User Management.
- **Vercel:** import the repo with root directory `web`.
- **Stan:** a free "Vibe Pass" product whose redirect points to `https://<vercel>/join?creator=<handle>`. Ask the Stan staff whether the Zapier "New Customer" trigger exists.
- **Mac:** update Xcode, Node 20+, CocoaPods (`brew install cocoapods`), and download the Qwen3-1.7B GGUF from Hugging Face.

**Environment variables to collect:**

- `web/.env.local`:
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `TWILIO_ACCOUNT_SID`
  - `TWILIO_AUTH_TOKEN`
  - `TWILIO_PHONE_NUMBER`
  - `COMPOSIO_API_KEY`
  - `COMPOSIO_SPOTIFY_AUTH_CONFIG_ID`
  - `COMPOSIO_YOUTUBE_AUTH_CONFIG_ID`
  - `HASH_PEPPER`
- `app/.env`:
  - `EXPO_PUBLIC_API_URL`
  - `EXPO_PUBLIC_SUPABASE_URL`
  - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
  - `EXPO_PUBLIC_MODEL_URL`

## 6. Status as of Sat Dec 5, ~12:30pm ET

- Sat ~2pm: backend P0 done and passing end to end locally (`npm run e2e`): join, profile, bump pairing, blurred 2nd-degree graph, intro SMS, YES/NO replies, unblur, stage feed. Score constants calibrated on seed data (median pair 40, typical best match 89). Not yet built: Expo app, `/join` and `/tap` web pages, `/stage` page, Composio sync, P1 routes (lures, checkin, roulette). Nothing is committed yet.
- Next step is to scaffold the monorepo and build P0 in this order:
  1. Schema and seed
  2. Shared interest list and scoring
  3. Web API routes
  4. Expo app (design system, Sync My Vibe with llama.rn, Privacy Receipt, Tap to Vibe, blurred matches, Request Intro)
  5. `/stage` projector
- Target: the P0 loop working end to end on real phones by **Sat ~11pm**. P1 (Lures, Audience DNA, Roulette, Find My, design pass) comes Sunday morning. Feature freeze is noon Sunday; submit by 4:30pm.

## 7. Technical decisions (Sat Dec 5, ~12:15pm ET)

**On-device model**
1. Qwen3 doesn't output raw floats. It picks 6–12 interests from the fixed 48-item list, each with a weight of 1–3, using JSON output constrained by grammar. `/shared` turns those picks into the vector deterministically. Spotify artist genres go through a lookup table first. The model handles only the long tail, such as YouTube channel names, plus writing openers.
2. Prompt input is capped at about 30 top artists plus 30 channels.
3. Only phones that sync, or that request intros (the opener), need the model. The bridge's phone doesn't. The model downloads once from `EXPO_PUBLIC_MODEL_URL` (Mac on the local network) into the documents folder. It isn't bundled into the build.

**Privacy**
4. The phone hashes stable IDs (`spotify:artist:<id>`, `yt:channel:<id>`, `tag:<slug>` for manual picks) as `sha256("vr1|" + id)`. The server stores `HMAC(HASH_PEPPER, client_hash)`. Matching still works, and a leaked database can't be reversed with a dictionary without the pepper.
5. Twilio sends the opener. The Privacy Receipt lists it as "shared with your consent when you requested the intro."
6. Contact upload is P1, and it's called "matching," not "private," because phone-number hashes can be brute-forced.

**Vectors and score**
7. The 48 interests: 16 music, 20 content/creator, 12 IRL/lifestyle. The IRL ones are filled only by manual picks.
8. The score uses centered cosine similarity: `1 - ((a - c) <=> (b - c))`, where `c` is a population centroid stored in a one-row table and refreshed on each profile upload. The Base and Rarity constants get calibrated on seed data so the median pair is about 40–55 and the best match about 85–95.

**Connections and intros**
9. Signup includes a clear "let friends introduce me" toggle (`discoverable`, default on). That counts as the target's consent, so only the bridge has to approve. The target can reply STOP. Double opt-in goes on the roadmap.
10. The bridge text says "Reply YES 7 / NO 7" with a short per-intro code. A bare YES maps to the bridge's latest pending intro.
11. The "group text" is sent as two individual Twilio SMS, one to each person, each with the other's name, number, and the opener. Real group MMS is optional if a Canadian number supports it.
12. If someone is reachable through several bridges, show the strongest one (most recent bump, then highest score with the requester) plus "+N other mutuals."

**Infrastructure**
- There are no logins. `/join` returns a random device secret, which is stored on the device and sent as a header. All writes go through API routes using the service role. Realtime uses server-sent broadcast channels, so no access-control rules are needed.
- Bump pairing runs inside one atomic Postgres function (`pair_bump`). Edges are unique on `(least(a,b), greatest(a,b))`.
- The `/tap/[username]` web flow does a real bump through iOS Safari `DeviceMotionEvent`, after a tap to grant permission, over HTTPS.
- Placeholder mode (no keys yet): if Twilio env vars are missing, SMS is logged and shown in the `/stage` feed, and `/api/dev/reply` simulates a YES or NO. If Composio is missing, sync uses fixture data plus the manual picker. Locally, use Postgres with pgvector until the Supabase keys arrive.
- Domain: the default `*.vercel.app` URL.

**Design**
13. Puck is drawn in SVG (react-native-svg plus Reanimated), with idle, thinking, cheering, and sad states. The web uses the same SVG.
14. `/stage` uses a dark Ink `#111111` background with Paper nodes, Tomato edges, and Sunshine for warm or new items, because light backgrounds wash out on projectors. The phone app stays on Paper. (Where `PLAN.md` mentions Alabaster, Obsidian, Acid Lime, or Plus Jakarta Sans, it's out of date. This section wins.)

## 8. Decisions (Sat Dec 5, ~1pm ET): cloud API first, on-device model later

This section overrides sections 3.3, 3.4 and 7.1–7.3 for now.

1. **Inference uses the Claude API for now** (`claude-opus-5-5`, `output_config.effort: "low"`, structured JSON output via `zodOutputFormat`). The on-device Qwen3 model via llama.rn comes later, once the P0 loop works.
2. There are two stateless server routes, the only places the model is called:
   - `POST /api/llm/interests`: takes top artists, genres and channel names. Returns 6–12 picks from the fixed 48-interest list, each with a weight of 1–3. `/shared` turns the picks into the vector, the same as before.
   - `POST /api/llm/opener`: takes the two first names and the decoded shared items. Returns one short intro opener.
   - Both routes never store or log their inputs. `ANTHROPIC_API_KEY` lives only in `web/.env.local`.
3. Genres go through the lookup table first, so the model only sees what the table can't map. If the API errors or refuses, the app falls back to the lookup plus manual picks, and to a template opener.
4. The app calls the routes through one `inference` module with `extractInterests()` and `writeOpener()`, so swapping in llama.rn later changes only that module.
5. **Pitch change while on the cloud API:** "raw data is never stored; the server keeps only a 48-number vector and hashes." Drop the airplane-mode demo and the "never leaves your phone" line until the on-device model is back.
6. The first build doesn't need the model download, `EXPO_PUBLIC_MODEL_URL`, or llama.rn. The Expo dev build is still needed later for Nearby Interaction and llama.rn.
7. Recommended scope (from the Sat ~12:45pm review): build the P0 loop first; Find My is deferred until P0 works end to end; pick one creator feature (Audience DNA is cheapest) before Lures.
8. New env var for `web/.env.local`: `ANTHROPIC_API_KEY`.

## 9. Backend notes (Sat ~2pm)

- DB access is direct Postgres (`postgres` package, `DATABASE_URL`), not supabase-js. On Vercel, use the Supabase **transaction pooler** URL (port 6543). Realtime is sent through the Supabase REST broadcast endpoint, on topics `stage` and `user:<id>`. Every event is also written to an `events` table, so `/stage` can poll `/api/stage/feed` if Realtime is down.
- The opener is two parts. The server adds "Ana, meet Aisha." because a blurred target's name isn't known on the requester's side. The model or template writes only the body.
- `/api/join` re-claims an existing user by phone number without SMS verification (hackathon tradeoff; on the roadmap).
- Seed phones are `+1555…`, and `sendSms` never texts those.
- The demo backup `ALLOW_DEV_REPLY=1` keeps `/api/dev/reply` working even with Twilio configured.

## 10. Mobile app (Sat ~1pm, built and verified in the iOS Simulator)

- `/app` is Expo SDK 58 with Expo Router (routes in `app/src/app`). It sits **outside** the npm workspaces because its React version differs from Next's. It uses `/shared` via `file:../shared`, and `metro.config.js` watches the repo root.
- Today it runs in **Expo Go**, because nothing needs a dev build yet: no llama.rn and no Nearby Interaction. Move to a dev build when either comes back.
- API URL: `EXPO_PUBLIC_API_URL`, else the Mac running `expo start`, on port 3000.
- Screens: welcome (join), sync (manual interest picks with 3 weights, plus typed artists that are hashed on the phone), receipt, then tabs for bump (accelerometer, code fallback, a dev-only simulate button) and matches (blurred cards, decoded "You both love X", ask to vouch, a poll every 3s, and a celebration modal when the card unblurs).
- `app/src/lib/inference.ts` is the only file that touches a model; swap in llama.rn there later.
- Verified end to end in the simulator against the local DB: join, sync, receipt, bump paired with Sarah, a blurred 67% match decoded as Kaytranada / Jamie xx / Channel Tres, the vouch text, YES, the live unblur "Meet Anaya", and the intro texts.

## 11. 3D + device notes (Sat ~1pm)

- The Matches screen has a 3D "vibe constellation" in `app/src/components/constellation.tsx`. It uses three.js and `@react-three/fiber/native` on expo-gl, which works in Expo Go. Style: toon shading plus inverted-hull ink outlines. Drag to spin. If GL fails, an error boundary drops the 3D view.
- `app/metro.config.js` pins `three` to one CommonJS file. Without that, R3F loads a second copy of three.js and breaks.
- Pass R3F `position` props as `[x, y, z]` arrays, not `Vector3` objects. Passing objects threw "Cannot assign to read-only property 'position'".
- The venue Wi-Fi blocks the phone from reaching the Mac. Over a USB cable it works: run `REACT_NATIVE_PACKAGER_HOSTNAME=<en14 169.254.x.x> npx expo start --lan`, and the app derives its API URL from that same host.
- Expo Go needs the CLI and the phone signed in to the same Expo account (chin2two, personal).

## 12. iMessage for the demo (Sat ~1:30pm)

- Free iMessage: the server runs on the demo Mac and sends through Messages.app via AppleScript (`web/lib/imessage.ts`). The recipient and text are passed as arguments, never spliced into the script, so text can't inject AppleScript.
- Replies: `web/instrumentation.ts` starts a watcher (when `IMESSAGE_ENABLED=1`) that reads new inbound rows from `~/Library/Messages/chat.db` every 2s with `sqlite3 -readonly`. It starts from the newest existing message, so old chats are never read. Text comes from `text` or is decoded from `attributedBody`. Each reply goes into the same `handleInboundSms` as Twilio.
- Send order in `web/lib/sms.ts`: iMessage, then Twilio, then simulated (placeholder). A failed iMessage send (e.g. an Android number) falls back to Twilio. `+1555` seed numbers are never texted.
- One-time Mac setup (the user does this): Messages signed in with iMessage on (spare Apple ID preferred); Full Disk Access for the app that runs `next dev`; allow the "control Messages" Automation prompt on the first send. Add `IMESSAGE_ENABLED=1` to `web/.env.local` and restart `next dev` (instrumentation only runs at startup).
- Works only while the server runs on that Mac (not on Vercel). `/api/dev/reply` stays available as a demo backup when Twilio isn't configured.

## 13. Spotify + YouTube sync via Composio (Sat Dec 5, ~1:30pm)

**Routes** (all except the callback need `x-vr-secret`; our user id is the Composio `user_id`):
- `POST /api/sync/connect { provider: "spotify"|"youtube", callbackUrl? }` returns `{ redirectUrl, alreadyConnected, placeholder }`. It checks status first, because Composio refuses a second ACTIVE account on the same auth config.
- `GET /api/sync/status` returns `{ placeholder, connected: { spotify, youtube } }` (ACTIVE accounts only).
- `POST /api/sync/fetch { provider }` returns `{ artists: {id,name,genres?}[], tracks: {id,name,artists[],album?}[] }` (Spotify) or `{ channels: {id,name}[] }` (YouTube), at most 30 each, with `cache-control: no-store`. Real results are **stored** in `synced_items` (see section 18); fixtures aren't. The payload is never logged, and errors are logged as status codes only.
- `GET /api/sync/callback?to=<app deep link>`: Composio lands here after OAuth and gets a 302 back into the app (only `exp:`, `exps:` and `viberater:` targets are allowed). This exists because Composio doesn't document whether a custom-scheme `callback_url` works. The base URL is `PUBLIC_BASE_URL`, else the request origin.

**Code:** `web/lib/composio.ts` calls Composio's REST API (v3.1, `https://backend.composio.dev/api/v3.1`, header `x-api-key`) with plain `fetch`. There's no SDK dependency.
- `GET /connected_accounts?user_ids=&statuses=ACTIVE&auth_config_ids=…`
- `POST /connected_accounts/link`
- `POST /tools/execute/{slug}`
- Tools: `SPOTIFY_GET_USER_S_TOP_ARTISTS` (`time_range: medium_term`, `limit: 30`) and `YOUTUBE_LIST_USER_SUBSCRIPTIONS` (`part: snippet`, `maxResults: 30`; there's no `mine` arg).
- Composio's wrapping inside `data` isn't documented, so the parser looks for the first `items` array (in `data`, `data.response_data`, …).
- Shared types are in `shared/src/sync.ts`.

**Env** (`web/.env.local`):
- `COMPOSIO_API_KEY`, `COMPOSIO_SPOTIFY_AUTH_CONFIG_ID`, `COMPOSIO_YOUTUBE_AUTH_CONFIG_ID`.
- Optional `COMPOSIO_TOOLKIT_VERSION_SPOTIFY` / `_YOUTUBE`. v3.1 runs "latest" when these are unset. Toolkit pages listed `20261201_00` / `20261116_01` on Dec 5.
- Placeholder mode is per provider: a missing key or auth config id means connect returns `placeholder: true` and fetch serves Toronto fixtures. Several fixture artists overlap with seed profiles.

**App** (`app/src/app/sync.tsx`):
- Connect buttons for Spotify and YouTube. The flow is `syncConnect`, then `WebBrowser.openAuthSessionAsync`, then polling `status` (8 × 1.5s), then `fetch`. The card shows the count and a few names.
- "Sync my vibe" sends synced artists (with genres), typed artists and channels to `extractInterests`. A synced feed alone is enough to enable the button.
- **Hashing:** artists are keyed by `artistKey(name)` (trim, lowercase, collapse whitespace), the same key as typed artists and the seed. One artist is one hash. Channels use `entityId.youtubeChannel(channelId)`. Everything is deduped by key before upload, and `items` stays index-aligned with the hashes. After the hackathon, switch to real Spotify ids plus a name alias.

**Gotchas:**
- Spotify has **no Composio-managed OAuth**. Create your own Spotify app with scope `user-top-read` and redirect URI `https://backend.composio.dev/api/v3/toolkits/auth/callback`.
- Spotify Development Mode (Feb 2026 changes): the app owner needs Premium, there's a 5-user cap per Client ID, and allowlisted users must be added in the dashboard. `popularity`/`followers` were removed from artists. `genres` is deprecated and often empty, so the model covers that gap.
- YouTube can use Composio-managed OAuth.
- Composio's `initiate()` is retired for managed OAuth. Use `link()` (`/connected_accounts/link`).
- Seed users store YouTube creators (Fireship, Lilly Singh, Dezeen…) as `spotify:artist:<name>`, so synced YouTube channels (hashed by channel id) never produce shared hashes with seed users; they only shape the vector.
- Verified in placeholder mode only: curl on all four routes, the mirrored app flow (a synced user decodes "Kaytranada, Jamie xx, Channel Tres" through a seed match), and the real code path against a mock Composio server. Not yet verified with real keys: the exact `data` shape and whether Composio accepts our http(s) callback.

## 14. THE PRODUCT LOOP (from the user, Sat ~2pm; this is the source of truth)

1. A creator posts a story. A fan replies with the keyword and gets the creator's Stan lead magnet (Vibe Pass).
2. The fan fills in the lead magnet with name, **phone** and **email**.
3. **We text them** (iMessage or SMS). They reply, and we send the **app link**.
4. They sign in on the app (Continue with Google, then phone) and **vibe with the creator** (the creator becomes a 1st-degree edge).
5. The creator **creates an event** (Lure). Their community **gets notified**.
6. People **meet in person**. Vibe-Rater tells each of them "someone else here shares your vibe on X" (music, Strava, Beli, …).
7. **Find My Vibe-Rater** (UWB distance and direction) helps them find that person.
8. They **bump**. Both get **20 seconds to snap a photo together**, and the photo is added to the graph (the edge).
9. Now they see each other's **2nd-degree** connections, and can ask a 1st-degree friend to vouch them in to a 2nd-degree one (SMS/iMessage YES).
10. Go up to someone new: "Can I get your Vibe-Rater?" Bump, and the loop repeats.

Identity glue: the Stan lead email and the Google sign-in email match through `email_hash`, so the account Stan pre-creates is the one Google signs into.

## 15. Google-first signup + calendar "people you've met" (Sat ~2:30pm)

- **Signup flow:** `POST /api/auth/start` creates a provisional user and device secret. `POST /api/auth/google/link` returns a Composio Google Calendar consent link (managed OAuth), which bounces back via `/api/sync/callback`. `POST /api/auth/google/complete` reads the identity via `GOOGLECALENDAR_GET_CURRENT_USER`. If that email hash already exists, it signs the device back into that account (the secret moves over and the empty provisional row is deleted). `PATCH /api/me` takes the phone (required), IG and toggle. The app then goes to `/people`, then `/sync`.
- **Env:** `COMPOSIO_GOOGLE_AUTH_CONFIG_ID` (googlecalendar toolkit, managed auth; consider narrowing scopes to `calendar.readonly`). Without it, the Google button falls back to the manual name + phone form.
- **Calendar:** `GET /api/calendar/suggestions` runs `GOOGLECALENDAR_EVENTS_LIST` over the last 60 days and the next 30. It keeps only attendee emails and counts, in memory, then hashes and matches them against `users.email_hash`, excluding existing friends. Each suggestion carries an HMAC `token`. `POST /api/calendar/accept` verifies the tokens and writes edges with source `calendar`. In placeholder mode it serves `FIXTURE_CALENDAR` (seed users' `firstname.lastname@example.com`).
- **Consent:** a second consent screen for YouTube stays on the sync screen. One combined screen would need our own Google OAuth app, or Composio support approving custom scopes. The consent page says "Composio", not Vibe-Rater.
- **Not verified with real keys:** the exact output shape of `GET_CURRENT_USER` and `EVENTS_LIST` (parsing is defensive), and whether attendee emails come back.
- **Stan webhook:** now accepts `email` and stores its hash with `onboarded=true`, so a later Google sign-in with the same email lands in the Stan-created account.

## 16. LLM via OpenRouter + Gmail (Sat ~3pm)

- **LLM:** `web/lib/llm.ts` uses OpenRouter when `OPENROUTER_API_KEY` is set (default model `anthropic/claude-opus-5.5`, low reasoning effort, JSON-schema output; override with `OPENROUTER_MODEL`). Otherwise it uses the Anthropic SDK. Measured: interests ~3.5s, opener ~2.5s. The key was pasted in chat, so rotate it after the hackathon.
- **Composio auth configs** (managed): googlecalendar `ac_9SlEnmc9tpHz`, youtube `ac_I3b-sTefYgf8`, gmail `ac_X88eHUPw2QUh`. Real-data checks: Calendar identity has no display name (it's the email), so the app asks for a first name. EVENTS_LIST returns `items[].attendees[].email`. YouTube subscriptions parse 30/30.
- **Gmail** (optional, metadata only, `include_payload:false`, `verbose:false`):
  - **People you email:** recipients of `in:sent newer_than:90d` (To/Cc), merged into `/api/calendar/suggestions` as `emails`.
  - **Vibe receipts:** `/api/gmail/receipts` counts mail from an allowlist of senders (`RECEIPT_SENDERS` in composio.ts: Strava, Beli, Ticketmaster, DICE, RA, Eventbrite, ClassPass, OpenTable, Resy, Goodreads, Letterboxd, AllTrails). It maps them to interests with `web/lib/receipts.ts`, and the sync screen merges them.
  - **App:** an optional "Connect Gmail" card on the signup details step, plus a row on the sync screen. `/api/auth/google/link {product:"gmail"}`, `/api/auth/google/status`.
  - **Verified on real data:** `messages[]` with `sender`, `to`, `subject`, `preview.body`. Even with bodies off, Composio still sends the subject and a preview. We read only `sender`/`to` and discard the rest (never stored or logged), so the app copy says "only senders and recipients, nothing stored". To tighten later, fetch per-message header-only metadata. Result on the user's inbox: 15 people emailed; receipts were Live Nation ×86, Eventbrite ×53, Ticketmaster ×9.
- **YouTube quota (Sat ~3:15pm):** Composio's MANAGED YouTube app shares one Google quota across all Composio customers, and it hit `403 quotaExceeded` mid-afternoon (it resets at midnight Pacific, 3am Toronto). The server now returns `429 youtube_quota` (classified, never echoed). The phone caches the last good fetch on-device (`app/src/lib/feed-cache.ts`, `[id, name]` pairs in SecureStore) and reuses it. A real fix for demo day: our own Google Cloud project with the YouTube Data API plus our own OAuth client in a custom Composio auth config (own 10k units/day). The catch is Google's unverified-app screen and test-user list.

## 17. Extra vibe sources: /connect-more (Sat ~3:30pm, side session)

**Verdicts (checked live Dec 5):**

| App | How | Status |
|---|---|---|
| Strava | Composio managed OAuth (`strava`, scopes read, activity:read, profile:read_all) | Built. Sport types over 90 days, plus clubs as items |
| Hevy | Official API, user pastes their Pro API key (Composio has only API_KEY auth, not managed) | Built. Direct `api.hevyapp.com/v1/workouts`, key used once, never stored |
| Letterboxd | Public RSS `letterboxd.com/<user>/rss/` (~50 diary entries, TMDB ids) | Built. Verified with a real user |
| Duolingo | Unofficial public JSON `duolingo.com/2017-06-30/users?username=` | Built (bonus source; can break without notice) |
| "Stomper" | Most likely **Stompers** (Soren Iverson's step-count-with-friends app). No API; it reads Apple Health | Stand-in built: on-device Pedometer (Core Motion, last 7 days) gives a step tier |
| LinkedIn | Composio managed OAuth works, but OpenID scopes only return name, photo, email and locale (no headline, positions or connections) | Not built: no vibe signal |
| Reddit | Composio managed, but its scopes lack `mysubreddits` | Not built: needs our own Reddit app (and Reddit now gates new apps) |
| Beli, Untappd, AllTrails | No API or Composio toolkit (Untappd stopped issuing keys) | Not viable. Beli is covered by Gmail receipts (§16) |
| Goodreads | API retired; `review/list_rss/<id>` now returns 404 | Not viable |

**Server** (`web/lib/integrations/*`, pass-through, status-only logging):
- `GET /api/integrations/status` returns `{ sources: { strava: { placeholder, connected } } }`.
- `POST /api/integrations/connect { source: "strava", callbackUrl? }` returns `{ redirectUrl, alreadyConnected, placeholder }`. It bounces through `/api/sync/callback`.
- `POST /api/integrations/fetch { source: "strava"|"hevy"|"letterboxd"|"duolingo", username?, apiKey? }` returns `{ source, placeholder, picks: InterestPick[], items: {key,name}[] }`.
- Placeholder mode: Strava without an auth config, or any other source without its username or key, returns fixtures with `placeholder: true`.
- Item keys: `strava:club:<id>`, `film:tmdb:<id>` (fallback `letterboxd:film:<slug>`), `hevy:exercise:<template_id>`, `duolingo:lang:<code>`, `steps:tier:<7|10|15>k`.

**Env:** `COMPOSIO_STRAVA_AUTH_CONFIG_ID` (set in `.env.local`), optional `COMPOSIO_TOOLKIT_VERSION_STRAVA`.

**App:**
- `app/src/app/connect-more.tsx` (route `/connect-more`, not linked from anywhere yet).
- `app/src/lib/integrations-api.ts` (client plus `readSteps()`).
- `app/src/lib/extra-sources.ts` stores results in memory plus SecureStore, one key per source, items capped at 12.

**Merge hook for Sync my vibe:**

```ts
const extra = await getExtraSources(); // ExtraSourceResult[]
picks = mergePicks(manual, modelPicks, receipts, ...extra.map((s) => s.picks));
entities.push(...extra.flatMap((s) => s.items)); // then the existing dedupe-by-key, clientHash(key)
```

Optionally skip `s.placeholder` sources for real profiles.

**Not verified:**
- A real Strava OAuth round trip and Composio's exact `data` shape. The parser is defensive and was unit-checked against 4 wrappings.
- A real Hevy key. Only the bad-key path was checked, and Hevy answered 401.
- The screen on a device.

### 17b. Follow-up (Sat ~4pm): Hevy by username, LinkedIn, Reddit dropped

- **Hevy by username: not viable.**
  - Hevy's logged-out web profile (`hevy.com/user/<u>`) only shows "download Hevy". Its code renders a `login-to-see-workouts` cell for logged-out visitors, and the SSR `workout_count` is 0.
  - The workout data comes from internal endpoints (`public_user_profile/<u>`, `user_workouts_paged`) gated by Hevy's private web-client key. We don't use that.
  - The Pro API key path stays.
  - Option for later: let users upload Hevy's CSV export (needs `expo-document-picker`).
- **Reddit: dropped** (user decision, Sat ~4:15pm). The code was removed. Note that Composio's managed Reddit config lacks `mysubreddits`, and new Reddit API apps need manual approval anyway.
- **LinkedIn: confirmed not viable.**
  - Sign In with OpenID Connect `/v2/userinfo` returns only sub, name, given_name, family_name, picture, locale and email.
  - Headline needs `r_basicprofile`, and LinkedIn says the Profile API is "restricted to those developers approved by LinkedIn". Industry and positions are partner-only.
  - No scraping. Instead, `/connect-more` has a "Your field" picker: 11 fields, pick up to 2. It produces picks plus a `field:<id>` item and is client-only (`mapFields` in `integrations-api.ts`, source `"field"`).
- **Other provider APIs, not built:**
  - Untappd: no new API keys.
  - AllTrails: no public API (hikes come through Strava).
  - Goodreads: API retired and RSS returns 404.
  - Cheap options for later: Trakt (free API, public user history with a client id) and Hardcover (free GraphQL API with a personal token) as Goodreads stand-ins.
- **Contract:** unchanged. The new `ExtraSource` value is `"field"`, and `getExtraSources()` already returns them.

## 17b. Demo account data (Sat ~3:45pm)

- The user's account (`a34a425f…`) keeps its REAL Gmail (and YouTube/Spotify when available). Everything else is SIMULATED: Strava, Hevy, Letterboxd, Duolingo and steps from `app/src/lib/demo-sources.ts`.
- **Flag:** `users.simulate_extras` (migration 0004). When it's on, the phone's sync merges the simulated sources (a real connection of the same source wins), so a later re-sync (e.g. YouTube after the quota resets) keeps them.
- **Setup:** `scripts/demo-me.ts <userId>` built the profile server-side once (real receipts + simulated picks; items in SIMULATED order). `matches.tsx` decodes shared items with `SIMULATED_ITEM_NAMES` when the phone has no item list yet.
- **Demo friend:** Sarah (`scripts/dummy.ts`, code `sarah`; was Riley) shares Parkdale Roadrunners, Past Lives and Aftersun. The user is connected to Sarah (bump) and to Emma + Mike (calendar). Seed people use simple names (map in `scripts/simple-names.json`); connect codes are first names (`web/lib/username.ts`). Results: Riley 73, Kwame 37, Aisha 31, and 21 second-degree matches.
- **YouTube quota fallback (Sat ~4pm):** when YOUTUBE_LIST_USER_SUBSCRIPTIONS hits `youtube_quota`, `fetchYoutubeChannels` pulls the same user's most recent SUCCESSFUL result from Composio's own execution logs (`POST /logs/tool_execution` filtered by tool_slug + user_id + status, then `GET /logs/tool_execution/{id}` → `data.response.body.data`). Composio keeps logs, including responses, for up to a year (unless ZDR). We still store nothing. On the user's account it recovered 30 channels in about 3.6s, which the model mapped to comedy, desi, science, ai-coding, gaming, streaming, film-tv and more.
- **Demo account rebuilt server-side (Sat ~4:15pm):** `scripts/demo-me.ts` now merges REAL YouTube (30 channels via the logs fallback, mapped by the model) + REAL Gmail receipts + SIMULATED sources (moved to `shared/src/demo.ts`; `app/src/lib/demo-sources.ts` re-exports it). Result: 18 interests, 39 items. `web/lib/demo.ts` `demoItems()` (YouTube channels then simulated, 10-minute in-memory cache) defines the upload order, and `/api/me` returns `demoItemNames` for `simulate_extras` accounts so the phone can decode shared items. Scores: Riley 74 (shares Veritasium, Parkdale Roadrunners, Past Lives, Aftersun), Kwame 45, Aisha 34; 21 second-degree matches, top 61.

## 18. Synced data is now STORED (user decision, Sat Dec 5 ~4pm)

This overrides the "pass-through, never stores raw data" rule in sections 3.3, 8.5 and 13, for Spotify and YouTube sync.

- **Table** `synced_items` (migration `0006_synced_items.sql`): `user_id`, `provider` (spotify/youtube), `kind` (artist/track/channel), `ext_id`, `name`, `rank`, `meta` jsonb (genres for artists; artists and album for tracks), `synced_at`. The primary key is `(user_id, provider, kind, ext_id)`. Each real sync replaces that provider's rows for the user, and deleting the user cascades. Code: `web/lib/synced.ts`.
- **Songs:** `SPOTIFY_GET_USER_S_TOP_TRACKS` (`medium_term`, 30) needs only `user-top-read`, so there's no reconnect. If it fails, artists still sync. Main artists of top songs are added to the artist list for interests and hashes (deduped by `artistKey`). Recently played needs `user-read-recently-played`, and saved songs need `user-library-read`; both would require reconnecting.
- **Receipt:** `/api/me` and `/api/profile` receipts now include `synced: { artists, tracks, channels }` and `rawDataStored: true` when any rows exist. The receipt screen shows "Saved from your sync: N artists · N songs · N channels". The welcome copy now says what you sync is saved.
- **Pitch:** drop "raw data is never stored". It's now "your synced taste is saved to your profile; matching uses the vector and hashed items".
- **Migrations:** `npm run db:push` (`scripts/migrate.mts`) applies `supabase/migrations/*.sql` once each to `DATABASE_URL`, tracked in `schema_migrations`. No psql needed. All migrations are idempotent (re-running them over the existing local DB was clean).

- **Supabase cloud is set up (Sat ~4:15pm):** project in ca-central-1. All 6 migrations are applied and the seed has run (40 users + creator, 100 edges), using a new `HASH_PEPPER`. `web/.env.local` now points `DATABASE_URL` at the transaction pooler (port 6543) and holds that pepper. Use the same two values on Vercel, or seed hashes won't match. Migrations and seed go through the session pooler: the same URL on port 5432. `next dev` must be restarted after a `DATABASE_URL` change, because `web/lib/db.ts` caches the connection on `globalThis`.

## 18. Stan → text → app link (Sat evening)
- **Wiring:** Stan "Vibe Pass" lead magnet → Zapier (Stan app, trigger **New Customer**, which also fires for lead sign-ups; it polls, so expect up to ~1–15 min depending on the Zapier plan) → **Webhooks by Zapier POST** (premium; use the free trial) → `POST /api/webhooks/stan?key=<STAN_WEBHOOK_SECRET>` with `name`, `email`, `phone`, optional `creator` (defaults to `STAN_CREATOR`, else the first creator). Ready-to-paste URL lives in the gitignored `stan-zapier.local.txt`.
- **Texts:** a new lead gets "Reply VIBE and I'll send your link" (`stan_state='welcomed'`, migration 0007). Any reply (or "LINK" any time) sends `PUBLIC_URL/get` (`stan_state='linked'`). Every sign-up (even a number that already has the app, or a repeat) gets the full welcome → reply → link flow. Logic in `web/lib/stan.ts`, hooked into `handleInboundSms`.
- **/get page:** "Open Vibe-Rater" → `EXPO_URL` (exp://… for Expo Go), plus an Expo Go install link. The USB link-local `exp://<cable IP>:8081` (the IP changes when the cable reconnects: `ifconfig | grep 169.254`) only works on the dev phone; other phones need `expo start --tunnel` and that URL in `EXPO_URL`.
- **Public URL:** a Cloudflare quick tunnel (`cloudflared tunnel --url http://localhost:3000`). The trycloudflare URL changes on every restart, so update `PUBLIC_URL` and the Zapier URL if it restarts.
- **Reply watcher gotcha (fixed):** instrumentation loads once at server start and never hot-reloads, so the iMessage poller ran stale `handleInboundSms` (the first VIBE reply got no link). The poller now POSTs each message to `/api/dev/inbound` (per-process token), which always runs current code. Needs one server restart (`scripts/dev-imessage.command`) to take effect.

## 19. Creator events (Vibe Lures)
- **Creator side:** `/creator?key=<CREATOR_KEY>` (link in the gitignored `stan-zapier.local.txt`). Drop an event: title, place, start, length, optionally pinned to Stan HQ (1.5 km check-in radius). Every fan of that creator (`creator_id` or any edge to them) gets a text with the app link. "Add demo crowd" checks in Sarah + Liam + the seeds closest in vibe to the real fans; "End" closes it.
- **Fan side:** Events tab (first tab). "I'm here" sends location (if pinned) → the vibe radar: everyone checked in, my score, and what we share (items decoded on the phone from `sharedIdx`, else interests). The headline is the best NEW person (not already a friend). New strong matches arriving → haptic.
- **Nudge texts:** on check-in, the best new person and I each get "👀 Someone at <event> shares your vibe on <interest> (N% match)" (score ≥ 55, max 2 per person per event, `lure_nudges`). Server only knows interests, never item names.
- **Demo stranger:** seed Liam shares Perfect Days, Dune: Part Two and Toronto Run Collective with the demo account (`scripts/dummy.ts`), so he scores ~65 and headlines the radar.
- Code: `web/lib/events.ts`, `web/app/api/events/**`, `web/app/creator/page.tsx`, `app/src/app/(main)/events.tsx`, migration 0008.
- **One-phone bump testing:** Bump tab (dev builds only) → type a code (default `liam`) → "Dev: practice bump with …" arms a stand-in for 60s (`bump_standins`, migration 0009, `/api/dev/stand-in`). The next real (or "Dev: simulate bump") bump pairs with that person through the normal `pair_bump`, so the edge, events and PairMoment are all real. Disabled on Vercel.
- **DB watchdog (Sat night):** venue Wi-Fi silently drops TCP connections and every query on them hung (macOS takes ~10 min to notice). `web/lib/db.ts` now exports a proxy over the pool; a 5s `select 1` ping with a 3s timeout swaps in a fresh pool when it hangs (versioned, so a hot reload replaces the timer). GET routes that fail with a dead-connection error (CONNECTION_DESTROYED etc.) are retried once in `handler()` (`web/lib/http.ts`).

## 20. Bump photo (20s), creator perks, warm intros
- **Rule:** skipping the photo changes nothing; taking it adds value. No points.
- **App:** after a real bump pairs (not connect-by-code), `components/bump-snap.tsx` opens a selfie camera (expo-camera) with a 20s countdown; Skip / timeout / denied camera all just close it. Photo is resized on the phone (900px JPEG) and posted to `POST /api/bump/photo` (accepted within 3 minutes of a paired bump between the two).
- **Stored on the edge** (`edges.photo_jpeg/photo_v/photo_at/photo_lure_id`, migration 0010), served by `GET /api/edge-photo/<a>/<b>?v=&s=` with an HMAC signature. People tab: 📸 badge on the friend, tap → polaroid with the event name.
- **Creator perk:** events can carry `perk_title` + `perk_url` (creator page: on drop, or "Save perk" on a live event). If both people are checked in to the same live event when the photo lands, both get a text "📸 You and Liam snapped a pic at Vibe Night! Maya unlocked …" once per person per event (`perk_claims`), and the app shows the perk card. Tonight's Vibe Night perk: "20% off Maya's Vibe Pass Pro" (no link yet; paste your Stan product URL on the creator page).
- **Warm intros:** a bridge I have a photo with is preferred as the bridge, its matches are tagged `warm` ("📸 warm intro") and ranked with +15, and the vouch text to that bridge ends with "📸 Remember Vibe Night? <photo link>".

## 21. Images on Cloudflare R2
- Bump photos and profile photos go to a **private** R2 bucket when `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` are set in `web/.env.local` (`web/lib/r2.ts`, aws4fetch, S3 API). Postgres keeps only the key (`users.avatar_key`, `edges.photo_key`, migration 0011).
- Our signed URLs don't change: `/api/avatar/<id>` and `/api/edge-photo/<a>/<b>` still check the HMAC, then 302 to a 10-minute presigned R2 URL. Rows without a key still serve from bytea, so nothing breaks before R2 is set up.
- Move existing bytea images: `npx tsx scripts/r2-move.mts` (dry run), then `--apply`.
- **Cable address changes (Sat night):** the Mac's USB link-local IP changes on every replug, which broke calls mid-flow (a bump paired, then the photo upload went to the dead address). The app now falls back once to the public tunnel (`EXPO_PUBLIC_FALLBACK_API_URL` in the gitignored `app/.env.local` = `PUBLIC_URL`) when the server can't be reached, and stays on it (`apiFetch` in `app/src/lib/api.ts`). A failed photo upload has a "Try again" that resends the same shot inside the 3-minute window. Expo now runs as `REACT_NATIVE_PACKAGER_HOSTNAME=chin2.local` (the Mac's Bonjour name), so replugs no longer change the URL; Expo Go keeps storage per URL, so every IP change used to wipe the phone's session and connected-apps list. If the phone ever can't resolve chin2.local, fall back to the current 169.254 IP.
- **3D perf:** all Canvases use `antialias: false` (expo-gl always renders at native 3x, so MSAA was pure cost); the map shares one sphere geometry and one material per colour across nodes, outlines, pod dots and the vouch bead (`constellation.tsx`). People shows a row of friend faces instantly and mounts the 3D preview ~450ms later.
- **UI sounds:** generated tones in `app/assets/sounds` (boop, tick, chime, shutter) played via `app/src/lib/sounds.ts` (expo-audio; plays in silent mode, mixes with music): Puck tap = boop, ChunkyButton = soft tick, bump paired = chime, bump photo = shutter. Springy text (boop bubble, "Connected" title) now fades; button/card/tab springs damped.

## 22. Find My Vibe-Rater (Expo Go version)
- UWB/Nearby Interaction stays cut (needs a dev build + two iPhones). Built instead: GPS + compass + "flash their screen".
- **Server** (`web/lib/find.ts`, migration 0012): `POST /api/find/ping` stores my spot only while I'm checked in to a live event (one row, stale after 2 min); `GET /api/find/<id>` returns theirs only if we're both checked in to the same live event (else 403 `not_at_same_event`); `POST /api/find/<id>/beacon` flashes their screen for 20s; `GET /api/find/beacons` = who's flashing me. Dev: `POST /api/dev/find {username, meters, beaconMe}` places a stand-in ~N m from me and can flash me.
- **App:** radar cards have "Find <name>" → `app/src/app/find/[id].tsx` (full-screen): compass arrow, "~24 m", hot/cold label + haptics that speed up, "Look around!" when within GPS accuracy, "Flash <name>'s screen", "Found <name>! Bump". `components/beacon-overlay.tsx` (Events, Bump, Find screens) pulses tomato/sunshine full-screen with "<name> is looking for you!". Events tab shares my spot every ~10s while I'm checked in.
- One phone: on Find, "Dev: <name> walks to you" (starts 40 m out, closes ~1.5 m/s with GPS-style wobble, flashes your screen on arrival; in-memory, dev server only), or "Dev: place 25 m away" / "Dev: they flash me".
- **More precise (not built):** UWB Nearby Interaction gives ~10 cm + direction but needs a custom native build on two iPhone 11+ (token swap via our server). Bluetooth RSSI is ~1-3 m, same build cost.

## 23. Find My Vibe-Rater, UWB mode (dev build, Apple Nearby Interaction)
- **What:** on two iPhone 11+ running the **dev build**, Find switches from GPS to the UWB chip: distance to ~10 cm ("3.2 m", "45 cm"), an arrow from the chip's azimuth, finer hot/cold haptics, "UWB precise" label. Everywhere else (Expo Go, simulator, older phones, the other person not on Find) it stays on the §22 GPS version. Flash / Bump / Dev buttons unchanged.
- **Native module:** `app/modules/nearby-interaction/` (local Expo module, autolinked from `app/modules`; pod `VibeNearbyInteraction` so it doesn't shadow Apple's `NearbyInteraction`). JS: `NearbyInteraction` from `app/modules/nearby-interaction` (null in Expo Go via `requireOptionalNativeModule`): `isSupported()`, `capabilities()`, `getDiscoveryToken()` (base64 NSKeyedArchiver of `NIDiscoveryToken`), `start(peerToken, { cameraAssistance?, extendedDistance? })`, `stop()`; events `onUpdate {distance, azimuth, elevation, horizontalAngle?, vertical?}` (radians; azimuth 0 = out the back of the phone, + = right; throttled to ~12 Hz), `onState {running|suspended|invalidated|peerRemoved, reason}`, `onConvergence {converged, reasons}` (camera-assist coaching), `onToken` (session re-created after invalidation → new token, re-post it). Camera assistance is auto: on only when `supportsDirectionMeasurement` is false and `supportsCameraAssistance` is true (iPhone 14+). Extended distance only if both tokens say so. Timeouts re-run the config; suspension end re-runs; invalidation re-creates (max 3 per 30 s, not on "denied").
- **Info.plist (app.json):** `NSNearbyInteractionUsageDescription`, `NSCameraUsageDescription` (camera assist + bump photo).
- **Server** (migration 0013 `uwb_tokens`, `web/lib/find.ts`, `web/app/api/find/[id]/uwb/route.ts`): `POST {token}` stores my token addressed to that person and returns theirs for me; `GET` = their token for me; `DELETE` withdraws mine. Same rule as GPS: both checked in to the same live event (else 403 `not_at_same_event`); tokens are addressed (a third person at the event can't read them), stale after 2 min (app re-posts every 30 s), swept after 10 min, never logged. Tested end to end over HTTP with temp users (privacy, staleness, event end, delete) and cleaned up.
- **App:** `app/src/lib/uwb.ts` `useUwb(peerId)`: posts my token, polls theirs every 2 s, starts the session when it appears (restarts if it changes), phases `waiting → connecting → ranging`; readings older than 3 s hand back to GPS. For the first ~10 s the screen says "Waiting for <name>'s phone…"; after that GPS shows with a note, and UWB still takes over if their token arrives. On leaving Find: `stop()` + `DELETE`.
- **The person being found does nothing (user decision, Sat night):** `components/uwb-responder.tsx`, mounted once in the root layout, runs `useUwbResponder`. While the app is open on any screen, it polls `GET /api/find/uwb/incoming` every 3 s (tokens addressed to me, fresh, same live event, both checked in). When someone is looking for me it posts my token back to them and runs a session with theirs, **without camera assistance** (only the finder needs direction), and shows a small sunshine pill, "📡 Maya is finding you". A phone runs one NI session: an open Find screen claims it (`claimForFind`) and the responder steps aside, then resumes when Find closes. App backgrounded = no polling (iOS suspends NI anyway). If their app is closed or they have no UWB, the finder falls back to GPS after ~10 s.
- **Verified (Sat ~7pm ET):** dev build installed and trusted on the user's iPhone 17 Pro; the module loads and posted a real discovery token from Find (460-char base64 NSKeyedArchiver archive, `$classname` NIDiscoveryToken) to `uwb_tokens`; HTTP e2e of all UWB routes 20/20 on the prod build + local Postgres (cleaned up). **Not verified:** actual ranging (needs a second iPhone 11+ with the dev build).
- **Two-phone test (Sat ~7:15pm ET): ranging WORKS** (user's iPhone 17 Pro + a second iPhone 17 Pro, `joe`): precise distance showed, but no direction. On iPhone 14+ the chip gives no `direction` without camera assistance, so the module now runs its own ARKit session (gravity-aligned world tracking, `setARSession`) for camera-assisted runs and, when NI gives neither `direction` nor `horizontalAngle`, computes the azimuth from `worldTransform(for:)` and the camera pose (`source: "world"`). The dev line shows `src uwb|horizontal|world|none`, `ar <tracking>`, `needs <convergence reasons>`. The Find layout was rebuilt to fit without scrolling (ring scales with screen height, one hint at a time, dev buttons behind a "▸ dev" toggle). Bump tab has a "Tap to bump" button (both tap together); in the dev build shaking opens the Expo dev menu (turn off "Shake device" in that menu's settings).
- **Dev build:** `expo-dev-client` is installed. NOTE: with expo-dev-client installed, `npx expo start` defaults to dev-client mode; use **`npx expo start --go`** to keep serving Expo Go. Build: `cd app && npx expo prebuild -p ios` (ios/ is gitignored) → `cd ios && pod install` → `xcodebuild -workspace VibeRater.xcworkspace -scheme VibeRater -configuration Debug -destination 'id=<UDID>' -allowProvisioningUpdates DEVELOPMENT_TEAM=<team> build` → `xcrun devicectl device install app --device <UDID> <path>.app`. The dev client connects to the existing Metro by URL (`http://<cable ip>:8081`). Free Personal Team builds expire after 7 days.

## 23. Local database + production server for the demo (Sat night)
- Venue Wi-Fi kept killing the server's Supabase connections (requests hung 6-11s, then bursts of 500s). The demo now runs on the **local Postgres** (`viberater-db` docker container, port 54329, pgvector): `DATABASE_URL` in `web/.env.local` points there; the Supabase URL is kept as `CLOUD_DATABASE_URL`. All cloud data was copied over (`npx tsx scripts/db-copy.mts cloud-to-local`); **copy it back after the event with `local-to-cloud`** (it replaces the target's rows). `web/lib/db.ts` follows `DATABASE_URL` live; `GET /api/dev/db` shows the active host + ping.
- **Production mode:** `scripts/prod-imessage.command` builds into `web/.next-prod` (`NEXT_DIST_DIR`, so it doesn't clash with dev's `.next`) and runs `next start` on :3000 with iMessage on. Requests take ~10 ms vs ~280 ms in `next dev`. Web code changes need re-running it (~1 min build); `scripts/dev-imessage.command` is still the live-reload option.
- Still in the cloud on purpose: R2 photos, Composio, OpenRouter, the Cloudflare tunnel, Supabase Realtime broadcast (best-effort).
## 24. Scale + latency pass (Sat night): measured at 50k users

**Load-test harness (separate database, never the demo data):**
- `viberater_load` database in the same `viberater-db` container. Create + migrate:
  `docker exec viberater-db psql -U postgres -c "create database viberater_load"` then
  `DATABASE_URL=postgres://postgres:postgres@localhost:54329/viberater_load npx tsx scripts/migrate.mts`.
- `npx tsx scripts/loadgen.mts [--users 50000] [--edges 500000]` (~1 min; refuses any database whose name lacks "load"):
  50k users (16 taste archetypes, ~10% without a vibe yet, ~40% with a photo), entity hashes from a 120k-item catalog with
  Zipf popularity (avg 18 per user), 30 creators with power-law fan bases (biggest: 18k fans), ~440k person-to-person edges
  from a heavy-tailed configuration model (median 12 friends, p99 134, max person 2,294), 2 live events with 5,000 and 2,000
  check-ins, 57k intros in every state, 430k bumps, 600k events-log rows, 200k SMS rows, 225k synced items. All phones are
  `+15559…` (never texted); each user's device secret is `load-secret-<username>`.
- `scripts/load-server.sh build|start`: a production server on **:3100** pointed at the load DB with iMessage, LLM,
  Composio, R2, Twilio and Realtime switched off (empty env values win over `.env.local`), dist dir `web/.next-load`.
  Stop it when done (`lsof -tiTCP:3100 -sTCP:LISTEN | xargs kill`).
- `npx tsx scripts/bench.mts [--out f.json] [--compare before.json] [--only graph,events] [--n 60] [--c 8] [--mixed 100]`:
  personas picked from the data (typical fan, peer without creators, newbie, max-degree hub, the 18k-fan creator, someone
  in the 5k room), 60 calls at concurrency 8 per case → p50/p95/p99/max + response size; `--mixed N` = N phones polling like
  the app. Results: `scripts/bench-results/{before,after}.json`.

**Before → after at 50k users** (production build, 40–60 calls per case at concurrency 8; ms):

| endpoint | p50 before → after | p95 before → after | payload |
|---|---|---|---|
| `/api/graph` typical fan (12 friends + an 18k-fan creator) | 3,402 → **24** | 7,948 → **68** | 12 KB |
| `/api/graph` peer (12 friends, no creator) | 1,831 → **26** | 27,480 → **40** | 15 KB |
| `/api/graph` newbie (5 friends) | 1,947 → **21** | 2,720 → **27** | 12 KB |
| `/api/graph` hub (2,294 friends) | 1,939 → **27** | 2,609 → **35** | 532 → 123 KB |
| `/api/graph` creator (18k fans) | 10,037 → **45** | 11,196 → **48** | 4.1 MB → 125 KB |
| `/api/events` checked in to a 5,000-person event | 1,834 → **385** | 2,968 → **497** | 970 → 15 KB |
| `POST /api/events/:id/checkin` (5k room) | 1,007 → **106** | 2,023 → **175** | 970 → 14 KB |
| `POST /api/intro` | 884 → **20** | 1,524 → **28** | |
| `POST /api/profile` | 69 → **19** | 175 → **28** | |
| `/api/stage/network` and `/api/stage/graph` | 3,518 → **75** | 3,669 → **77** | 67 MB → 412 KB |
| `/creator` page (dashboard + Audience DNA × 30 creators) | 62,427 → **148** | 64,439 → **1,386** | |
| `POST /api/join`, Stan webhook | 27 / 58 → 35 / 56, **errors 51/60 → 0** | | |
| `/api/me`, `/api/stage/feed`, `/api/stage/recent`, events not checked in | 10–17 → 8–13 | | |
| soak: 100 phones polling graph/3s + events/5s | graph 29,870 → **1,822**, events 14,613 → **1,442** | 53,789 → 6,128 | |

`POST /api/bump` stays ~220 ms by design (the first phone polls every 200 ms for its partner). The soak is still
CPU-bound on one Node process at ~45 req/s; see "next".

**What changed:**
- Migration `0014_scale.sql` (applied to the load DB and the local demo DB; **not** the cloud yet, run it there before or
  after `db-copy local-to-cloud`):
  - `entity_hash_counts` (hash → number of users), kept by a trigger on `users` (insert/update of `entity_hashes`/delete,
    rows locked in hash order; a truncate resets it; `rebuild_entity_hash_counts()` recounts). `hash_counts()` keeps its
    signature but is a primary-key lookup: it was a scan of every user's hashes, ~1.3 s per call, twice per `/api/graph`.
  - `second_degree(p_user, p_limit default 400)`: similarity once per target instead of per (bridge, target) row,
    UNION ALL joins instead of OR joins, bridges limited to the 1,000 most recent friends, and the shared-item arrays only
    for the best `p_limit` candidates (similarity, +0.25 when any item is shared). Checked against the old function on
    100 random load users: identical top-25 score lists for 99 (the set differences were equal-score ties).
    One-argument calls still work (the default), so old builds keep running.
  - `refresh_centroid()` runs at most every 30 s once `users` has over 5,000 rows (the demo still refreshes every upload).
  - `fans_of(creator)` (index-friendly union) used by event texts, the creator dashboard and Audience DNA; the old
    `OR exists` form was a nested loop over every user (73 s for the dashboard).
  - Indexes: `users(creator_id)`, `users(username text_pattern_ops)`, `users(created_at)`, `intros(requester, target,
    created_at)`, `intros(updated_at) where INTRO_SENT`, `bumps(user_id, server_ts)`, `edges(photo_lure_id)`, `edges(created_at)`.
- `web/lib/matches.ts`: each user's 2nd-degree candidate rows are cached for 10 s (intro states, photos and scores are
  always fresh) and dropped right away on that user's bump, connect, calendar accept or profile upload. Friends list
  capped at the 500 most recent.
- `web/lib/stats.ts` `vibeUserCount()`: the rarity denominator cached 30 s instead of a count on every request.
- `web/lib/events.ts`: the radar shows the 60 strongest vibes in the room (it sent all 5,000 people, ~1 MB per poll).
  `here` still counts everyone.
- `/api/stage/network` (and `/api/stage/graph`, now the same handler): creators + people in the 3,000 most recent
  connections + 300 newest sign-ups, capped at 2,500 nodes. Stats count everything. Small networks are shown whole.
- `/api/graph`, `/api/events`: weak ETag + `Cache-Control: private, no-cache` + `Vary: x-vr-secret` (a 304 when
  unchanged, for clients that revalidate; the app code is unchanged by this).
- `web/lib/username.ts` `withFreshUsername()`: `/api/join` and the Stan webhook retry when two people with the same
  first name sign up in the same moment (that was a 500). Username lookup uses a prefix index instead of a regex scan.
- `web/lib/db.ts`: pool 5 → 12 connections (`DB_POOL_MAX`), and the watchdog pings on its own connection. Pinging
  through the busy pool made it "replace" a healthy pool under load (6 times in the baseline run), piling up connections.
- `scripts/db-copy.mts`: copies only tables both sides have and rebuilds `entity_hash_counts` on the target.
- App: People polls every 6 s unless an intro is waiting on a bridge (then 3 s, so the live unblur is unchanged); Events
  polls every 10 s unless you're checked in somewhere (then 5 s). Focusing either screen still loads at once.

**Rerun:** loadgen (above) → `scripts/load-server.sh build` → `scripts/load-server.sh start` (background) →
`npx tsx scripts/bench.mts --mixed 100 --out scripts/bench-results/after.json --compare scripts/bench-results/before.json`
→ `npx tsx scripts/e2e.mts http://localhost:3100` (10/10 PASS on the load DB) → stop the :3100 server.

**Noticed, not fixed:** every `/creator` render in a production build logs "Functions cannot be passed directly to
Client Components" (the inline `"use server"` form actions in `web/app/creator/page.tsx`); the page still returns 200.
`addDemoCrowd` still scans all users (`phone like '+1555%'`), fine for the demo button only.

**Next, for real scale:**
- Run more than one Node process (or serverless) behind a load balancer: the 100-phone soak is CPU-bound in one process.
- Push instead of poll: Supabase Realtime (already emitted on `user:<id>`) or SSE to tell the app when its graph or room
  changed; then `?since=` / ETag polling only as a fallback.
- Precompute 2nd degree per user (a materialized table refreshed on edge/profile change via a queue) and keep the radar
  per event in Redis; the 10 s in-process cache becomes a shared cache.
- Read replicas for `/api/graph`, `/api/events`, `/stage`; PgBouncer in transaction mode in front of Postgres.
- A job queue (SQS/BullMQ) for outbound SMS/iMessage: `createEvent` texts every fan inline today (18k texts in one request).
- CDN for avatars and bump photos (R2 public bucket behind signed URLs or Cloudflare Images) instead of 302 per image.
- pgvector HNSW only helps for "similar people anywhere" features: today similarity is always within a bounded set
  (friends of friends, one room) and uses a moving centroid, so an index wouldn't be used.
- Partition or prune `events` (append-only log, 600k rows in the test) and `sms_log` by month.

## 24. Download hook: personal teaser + ticket (Sat night)
- **Why:** "here's an app link" isn't a reason to install. Now the Stan lead sees a specific, personal reason before installing.
- **Form:** the Vibe Pass gets one optional custom question, "Your #1 artist or creator right now?", mapped in Zapier to a `vibe` field (also accepts `favorite`/`answer`).
- **Server** (`web/lib/teaser.ts`): the answer becomes the same peppered artist hash the app uploads (exact matches) + up to 2 interest slugs via the LLM (6s cap). Raw text is never stored (kept in memory a day only, for wording). Added to a new lead's `entity_hashes`/`tags` (only while they have no vibe). The lead gets a numbered **ticket** to the creator's next event (`tickets`, migration 0015).
- **Text 1:** "Hey Ana! … 3 people in Maya's crew are into Fred again.. too, and 3 of them are going to Vibe Night 👀 Your ticket #004 to Vibe Night is saved 🎟️ Reply VIBE to see who." **Text 2:** personal link `/get?t=<userId>.<hmac>`.
- **/get?t=…** shows their blurred matches (initial + "into Fred again.." + going badge), the ticket card, and "See who · open Vibe-Rater". Invalid token = plain page.
- **App:** Events cards show "🎟️ TICKET #004 · You're on the list" until check-in, and "N going" (tickets + check-ins).
- Demo data: Sarah + Grace now follow Maya; Grace + Anna hold Vibe Night tickets, so "Fred again.." gives 3 matches / 3 going.

## 25. Vibe Pods + photo wall (Sat night)
- **Pods** (`web/lib/pods.ts`, migration 0016): creator page → "🎨 Pod time!" on a live event groups everyone checked in into pods of ~4 by centered-cosine vibe (strangers preferred: -0.35 if already connected; real phones seed pods first so they get the best matches), gives each a colour (🟢🟡🔵🔴🟣🟠🟤⚫) and a shared-interest topic, texts real phones ("You're in the 🟢 Green pod with Ben, Jordan + Josh…"), and emits a `pods` event. A round stays active 30 min; a new tap = new round.
- **App:** `components/pod-overlay.tsx` (Events + Bump) polls `GET /api/pods`; a new round flashes full-screen in the pod colour with members + topic, chime + haptics; "Hold up my colour" = solid colour screen to wave around. Events card shows "🎨 Your pod" with members and the same button.
- **Projector** (`/stage`): "Pod time" ticker line + full-screen moment with colour swatches; a polaroid wall of the 12 newest bump photos along the bottom (`GET /api/stage/photos`), and a new photo gets the full-screen "📸 Photo bump" moment with the actual picture. Key `2` previews it with the newest photo.

## 26. Creator mode in the app (Sat night)
- **First screen:** two choices, "👋 I'm here to meet people" / "★ I'm a creator", then the same Google sign-in. Creator: `PATCH /api/me {isCreator:true}` + `session.mode = "creator"` → `/creator`. Me tab has a Fan / Creator switch; the creator screen has "Fan mode". `index.tsx` routes by `session.mode`.
- **Creator dashboard** (`app/src/app/creator.tsx`, API `web/app/api/creator/**`, `web/lib/creator.ts`; creator-only, and only your own events): fan count + "Load demo fans" (seed people become your fans, demo helper), live events with stats (here / going / 📸 / perks / pod round) and "🎨 Pod time!", "Add demo crowd", "End"; "Drop a Vibe Lure" form (title, place, start, length, Stan-HQ pin, photo perk + link) that texts all your fans; Audience DNA (top interests + 3 Stan product ideas).
- Your own account is the creator. Stan leads still go to `STAN_CREATOR` (Maya) unless you change that env var to your username.
- **Fans = people who came in through you:** `fans_of()` (migration 0017) is `creator_id = you` or a `stan` edge pointing at you. Bump/calendar friends are not fans (they were being counted, texted about events and fed into DNA).
- **Fix:** "Add your face" on the Me card flipped the card instead of opening the photo picker: hit-testing used `locationX/Y`, which is relative to the touched child. Now page coords minus the card's window origin; tapping the empty photo window also opens the picker.

## 27. Stanley integration (Sat night, side session)
**What Stanley is (researched Dec 5 2026):** Stan's "AI Head of Content", now a separate subscription product (getstanley.ai, dashboard stanley.stan.store; $49–$3,000+/mo, not part of Stan Store's Creator / Creator Pro plans). You text it ideas (iMessage/SMS, WhatsApp, Telegram, voice notes, file attachments) and it drafts and schedules posts for X, LinkedIn, Threads and Instagram. It keeps a knowledge base called the **Brain** (pages My Human / Instructions / Strategy / Topics; folders for files, photos, skills, sources) and runs recurring jobs called **Rituals**.
- **Can't:** no public Stan or Stanley API, no webhooks, no third-party plugins or tool definitions. Zapier "Stan" has only 4 Stan Store triggers (New Customer, New Membership, Pre-Cancellation Membership, Cancelled Membership), with 0 actions and nothing for Stanley.
- **Can:** take pasted text or uploaded files into the Brain. Its integration list also names "Stanley MCP" but doesn't document it, so it's unknown whether Stanley can consume a remote MCP server. Ask Stan staff at the venue; if it can, point it at our MCP URL.
- So we offer three routes: (1) **a briefing to paste or upload** (works today), (2) **a remote MCP server** (Stanley MCP if it consumes servers, or Claude / ChatGPT / Cursor today), (3) **REST + OpenAPI** for GPT actions, Zapier "API Request", n8n and similar.

**Code:** `web/lib/stanley.ts` exports these (the app can reuse them):
- `audienceVibes(creatorId)`
- `contentIdeas(creatorId, {fresh?})`: 5 content ideas, each with format / hook / why / audience slice + share / Stan tie-in, plus Audience DNA's 3 product ideas. Uses `structured()` with a 20s race, and falls back to `templateContentIdeas`. Cached 10 min per creator, 1 min on fallback.
- `stanleyBriefing(creatorId)`
- `stanleyKey(creatorId)`
- `briefingToken(creatorId)`

`web/lib/audience.ts` now also exports `audienceStats` (uncached SQL aggregates). The MCP server is in `web/lib/stanley-mcp.ts`.

**Endpoints:** every one except openapi.json needs `Authorization: Bearer vrk_…` (or `X-API-Key`). Keys in the query string are ignored.
- `GET /api/stanley/audience`: fan count, 7/30-day joins, top interests (share vs app-wide, lift), surprising overlaps (+ "also into"), category mix, trending interests among the newest fans (last 7 days, or the newest third when the creator is brand new), and events (totals for tickets, check-ins, unique attendees, bump photos and perk unlocks; attendees' top interests; last 5 events with pod rounds and perk).
- `GET /api/stanley/ideas[?fresh=1]`
- `GET /api/stanley/briefing[?download=1]`: plain text, or a `.md` file to upload. It also accepts `?t=<briefingToken>` (read-only, 7 days, HMAC-signed) for "paste a link".
- `GET /api/stanley/openapi.json`: public OpenAPI 3.1, contains no data.
- `POST /api/mcp`: Bearer key. `POST /api/mcp/<vrk_key>` is the same server for clients that only take a URL. It is stateless Streamable HTTP with JSON replies, protocol versions 2024-11-05 through 2025-11-25.
  - Tools (all read-only): `get_audience_vibes`, `get_content_ideas {fresh?}`, `get_stanley_briefing`.
  - Resource: `vibe-rater://audience/briefing`.
  - GET returns 405, since the server never pushes a stream.
- Rate limit: 60 requests/min per creator, in memory.

**Keys:** `vrk_<creator uuid hex>_<32 hex HMAC>`, derived from `HASH_PEPPER` (`pairToken("stanley-key-v<STANLEY_KEY_VERSION>", id, "api")`). They're stateless and per creator, valid only for an `is_creator` user, and compared in constant time. The global `CREATOR_KEY` doesn't work as one. To revoke every key, bump `STANLEY_KEY_VERSION`. There's no per-creator revoke yet; that would need a DB table.

**Privacy rules:**
- Aggregates only: counts and shares. Never a fan's id, name, username, phone, email, tags, vibe or item hashes.
- Interest slices with fewer than 3 fans are withheld (`MIN_SLICE`).
- Audiences under 3 tagged fans get no breakdown.
- The trending cohort and the earlier fans each need at least 3 people.
- The LLM sees only the same aggregates.

**Creator page:** `/creator?key=…` has a new "Connect Stanley 🤖" section under Audience DNA, one per creator. It shows the 5 content-idea cards, then:
- Step 1: Copy briefing, Download .md, or Copy 7-day link.
- Step 2: hidden behind a `<details>` so it isn't shown on the projector. It has the vrk key, the MCP URL (with the key in the path, or the Bearer form) and a link to the OpenAPI spec.
- A briefing preview.

The copy button is `web/app/creator/CopyButton.tsx`.

**How a creator connects:**
- **Today:** Copy briefing → text it to Stanley, or Download .md → Stanley app → Brain → Sources / files.
- **MCP:** in Claude, Settings → Connectors → Add custom connector → paste the MCP URL. ChatGPT developer-mode connectors and Cursor work the same way.

**Verified (Sat night)** on a production build on :3200 against the local demo DB, Maya, 34/34 checks passing:
- Auth: no key, garbage key, forged signature, another id with Maya's signature, key in the query string, the global CREATOR_KEY, a tampered or expired link token → all 401.
- Privacy:
  - The JSON has no individual-level field names.
  - Every slice has at least 3 fans.
  - None of Maya's 21 fans' names, usernames, phones or ids appears in the audience, ideas or briefing output.
  - No 64-hex hashes appear in any output.
- Ideas: 5 content + 3 product ideas from the LLM; the template fallback was checked separately.
- MCP, with the official `@modelcontextprotocol/sdk` 1.32 client over both header and URL-key auth: initialize, tools/list, all three tools/call, resources/read, unknown tool → error, forged key → rejected, raw 401 with `WWW-Authenticate`, GET → 405.

## 28. Your real Spotify + Hevy in the demo profile (Sat night)
- `web/lib/demo.ts` item order is now: YouTube channels → **Spotify top artists** (medium_term, via Composio; key `spotify:artist:<artistKey(name)>`, same as the phone) → **real Hevy** (if `users.hevy_username`, migration 0019) → simulated items (minus the simulated Hevy when real Hevy exists). `scripts/demo-me.ts` feeds artists + channels to the LLM. The server's `/api/me` `demoItemNames` uses the same list, so a prod rebuild is needed whenever its shape changes.
- Spotify "recently played" fails (Composio's Spotify auth lacks `user-read-recently-played`); short_term top tracks were empty; medium_term works.
- Hevy without Pro: only the public workout count is readable (`hevy.com/user/<u>` → `__NEXT_DATA__` metadata `workout_count`), bucketed into `hevy:workouts:10+|50+|100+|250+`. Workouts/splits need Hevy login or a Pro API key.
- Vaibhav after the rebuild: 69 items, 13 strong interests; shares Drake/PARTYNEXTDOOR (Megan), Diljit Dosanjh + Karan Aujla (Lauren), Diljit (Rachel), PARTYNEXTDOOR (Sofia).

## 29. Production texting: outbox + Mac iMessage relay (Sat night, side session)
- **Why:** the web server can't drive Messages.app once it runs in the cloud. Now the server queues texts and a relay agent on the Mac sends them and forwards replies. Hosted iMessage APIs (Sendblue ~$100/line, LoopMessage, Blooio, Linq) can plug in later as another transport.
- **Switch:** `SMS_TRANSPORT` in `web/lib/sms.ts`. **Unset = `direct` = exactly the demo** (iMessage on this Mac → Twilio → simulated). `relay` = enqueue into `outbox` and return (~20 ms per intro). Also `twilio`, `simulated`, `sendblue` (stub, unverified, send-only; `web/lib/senders.ts` is the provider seam: `TextSender { channel, configured, send, softFail }`). +1555 numbers are never texted on any transport (`RELAY_ENQUEUE_FAKE=1` queues them for tests only). `sms_log` and the stage `sms` event work as before (channel `relay`).
- **DB** (migration `0018_outbox.sql`, applied to the local demo DB and the load DB, NOT the cloud yet): `outbox` (phone, body, status queued/sending/sent/failed, attempts, next_attempt_at, claim uuid + claimed_by + claimed_until = the lease, dedupe_key unique, channel, error code, sent_at), `relay_heartbeats`, `relay_inbound` (chat.db guids already handled). Logic in `web/lib/outbox.ts`.
- **Relay API** (`web/app/api/relay/*`; 404 unless `RELAY_TOKEN` (32+ chars) is set; `Authorization: Bearer` only, SHA-256 + `timingSafeEqual`, query strings ignored; `no-store`):
  - `POST /pull {relayId, max≤20, leaseSec 30–600, info}`: heartbeat + claims due rows with `FOR UPDATE SKIP LOCKED` and a lease; an expired lease is re-delivered. Hands out nothing unless the server is in relay mode.
  - `POST /ack {results:[{id, claim, ok, error?, permanent?, release?}]}`: ok → sent (accepted even with a stale claim: it prevents a second send). Failure → requeued with backoff 15 s / 1 m / 4 m / 16 m, failed after `RELAY_MAX_ATTEMPTS` (5) or at once if `permanent` (not on iMessage); then Twilio if configured (same fallback as direct). `release` (Mac can't send: Automation denied / signed out) requeues without counting the attempt. Failure acks need the current claim (`stale_claim` otherwise). Rows still pending after `RELAY_MAX_AGE_MIN` (6 h) are dropped as `expired`.
  - `POST /inbound {from, body, guid}` → `handleInboundSms` (vouch YES/NO, Stan VIBE/LINK, STOP); a repeated guid answers `duplicate`.
  - `GET /health` → `{ok, transport, relays:[{id, lastSeenSecAgo, online, info}], queue:{queued, sending, sent24h, failed24h, oldestPendingSec}}`; ok = a relay pulled in the last 30 s.
  - In relay mode the server never starts its own chat.db poller (`instrumentation-node.ts`), and `/api/dev/reply` is closed (unless `ALLOW_DEV_REPLY=1`; never set that in the cloud).
- **Agent** `scripts/imessage-relay.mts` (run via `scripts/imessage-relay.command` from Terminal: Full Disk Access, `caffeinate`, auto-restart; config in `~/.viberater-relay/relay.env`, outside the repo). Loop: chat.db replies → `/inbound` (reuses `readInboundSince`/`isEcho`/`decodeAttributedBody` from `web/lib/imessage.ts`; first run starts at the newest row; position saved per server; replies older than 30 min skipped) → `/pull` → `sendIMessage` (same AppleScript) → `/ack` right after each send. A local **sent-ledger** (written before the ack) re-acks a re-delivered id instead of sending it twice. Server down → backoff 2 s…60 s; bad token → retry every 60 s. Errors are classified from osascript **stderr only** (`classifySendError`): timeout / automation_denied / no_imessage_account / not_imessage / osascript_error. Logs carry ids, counts and codes, never numbers or text. `RELAY_DRY_RUN=1|fail|permanent|noack` never sends. Refuses non-https server URLs except localhost.
- **Tested** (`scripts/relay-test.mts`, 37/37, on a prod build on :3300 against the `viberater_load` DB so nothing hit the projector feed; cleaned up): auth (none/wrong/query-string → 401), intro → queued (not sent inline), lease exclusivity, stale claims, idempotent ack, relay YES → intro_sent + unblur, guid dedupe, backoff 15/60/240/960 s → failed on the 5th, permanent, release, 31 s lease expiry → re-delivery as attempt 2, health, then the real agent in dry run on a fake chat.db (attributedBody decoding, skips history / my own / 2 h-old rows, YES → intro_sent, sent-ledger re-ack, no PII in logs, unreachable-server backoff). Default mode regression: `e2e.mts` 10/10 with `SMS_TRANSPORT` unset, outbox untouched, relay routes 404. Run it again: start a relay-mode server (see the header of `scripts/relay-test.mts`), then `RELAY_TOKEN=… DATABASE_URL=…/viberater_load npx tsx scripts/relay-test.mts http://localhost:3300`.
- **Not verified:** a real send/receive through the agent (Claude's shells have no Full Disk Access; dry run only), Sendblue. Known limit (same as direct mode): Messages often accepts a send to a non-iMessage number and fails later ("Not Delivered"), so that failure isn't seen; checking chat.db's `error` column after a send would catch it.
- **Deploy:** step by step in `DEPLOY.md` (env var list, Supabase pooler notes, Vercel deployment protection vs the relay, what in-memory state doesn't survive multiple instances). To turn it on: Vercel `SMS_TRANSPORT=relay` + `RELAY_TOKEN`, Mac `relay.env` with the same token + the Vercel URL, run `scripts/imessage-relay.command`, check `/api/relay/health`.
- **Deployed (Sat ~9:40pm ET, user-approved): https://viberater-three.vercel.app** — Vercel project `viberater` (gigabitepros-projects, root directory `web`, Node 22 via `engines` in `web/package.json`), production, `SMS_TRANSPORT=relay`. Env: the 21 names in DEPLOY.md (`DATABASE_URL` = Supabase transaction pooler) + `PUBLIC_URL`. Before the deploy, Supabase got migrations 0014–0019 and `db-copy local-to-cloud` (46 users). Checks: `/api/relay/health` 401 without/with a wrong token, `ok:true` with a dry-run relay; `/api/stage/*`, `/get`, `/stage` 200 (~0.2 s); `/api/dev/{db,reply,imessage}` 404. Redeploy from the repo root with `npx vercel@56.2.1 deploy --prod` (the global CLI 41 is too old for Vercel's API); `.vercelignore` uploads only `web/`, `shared/` and the root package files (never `.env*`). Nothing points at it yet: the app, Zapier and the demo still use the Mac on :3000.
- **The Mac's relay config is ready** in `~/.viberater-relay/relay.env` (URL + token, mode 600). **Don't start `scripts/imessage-relay.command` while the demo server on :3000 runs with iMessage on**: both would read chat.db and handle every reply (one against the local DB, one against the cloud). Start it when you switch over.

## 30. PRODUCTION: everything on Vercel + Supabase (Sun Dec 6 ~1pm ET, user-approved)
- **Live:** https://viberater-three.vercel.app (Vercel project `viberater`, root `web`) against the Supabase cloud DB (`CLOUD_DATABASE_URL` in `web/.env.local`; Vercel's `DATABASE_URL` is the same transaction-pooler URL). The Mac now only runs the **iMessage relay** (`scripts/imessage-relay.command` in a Terminal window; config `~/.viberater-relay/relay.env`). The local `:3000` server is stopped; the tunnel URL is dead (old texts' `/get` links pointed at it).
- **Data:** cloud migrated to 0022 (0021 `reveal_met` + new `0022_dev_walkers`), then `db-copy local-to-cloud` right after `:3000` stopped. `npx tsx scripts/db-compare.mts` = schema diff + row counts local vs cloud (expected diffs: `entity_hash_counts` drops a zero-count row; local has an extra renamed `0018_hevy_username` migration row).
- **Entry points:** app `EXPO_PUBLIC_API_URL` + fallback = Vercel (`app/.env.local`); Zapier "Webhooks by Zapier POST" → `/api/webhooks/stan?key=<STAN_WEBHOOK_SECRET>` (full URLs in gitignored `stan-zapier.local.txt`); projector `/stage`; creator page `/creator?key=<CREATOR_KEY>`.
- **Vercel env:** the DEPLOY.md list, plus `PUBLIC_URL` and `PUBLIC_BASE_URL` = the Vercel URL (`PUBLIC_URL` had been empty, so text links/photo URLs fell back to localhost) and `DEMO_KEY` (new, sensitive).
- **Demo helpers in the cloud:** `/api/dev/stand-in` and `/api/dev/find` (+ the stand-in branch of `/api/bump`) work on Vercel only with header `x-demo-key: <DEMO_KEY>` (`web/lib/demo-key.ts`, 404 otherwise; unchanged on the Mac). The app sends it on those calls from `EXPO_PUBLIC_DEMO_KEY` (gitignored). The Find walker moved from memory to the `dev_walkers` table so it works across Vercel instances. Creator dashboard, demo fans, demo crowd, pods, `/stage`, `/get` needed nothing. `/api/dev/{reply,db,imessage}` stay 404.
- **OAuth:** no console changes. Google sign-in, Gmail, YouTube, Spotify, Strava all go through Composio (provider redirect URIs point at Composio); our bounce `/api/sync/callback` is built from `PUBLIC_BASE_URL`.
- **Check production:** `npx tsx scripts/e2e-prod.mts [--find]` (fake +1555 people only, YES posted as the relay would, demo-key gate, stand-in bump, Find walker with `--find` (a short live event shows on /stage for a few seconds), stage routes/timings; deletes everything it created). 26/26 on Dec 6. Relay: `curl -H "Authorization: Bearer $RELAY_TOKEN" …/api/relay/health`.
- **Redeploy:** repo root, `npx vercel@56.2.1 deploy --prod` (deploys the working tree, committed or not).

### Fall back to the Mac (if Vercel/Supabase/venue Wi-Fi misbehaves)
1. **Stop the relay first** (Ctrl-C its Terminal window): two chat.db readers = every reply handled twice.
2. Pull the cloud's newer rows down: `npx tsx scripts/db-copy.mts cloud-to-local` (replaces local rows), check with `scripts/db-compare.mts`.
3. Start `scripts/prod-imessage.command` from Terminal (`:3000`, iMessage direct, local DB) and a tunnel: `cloudflared tunnel --url http://localhost:3000`; put the new tunnel URL in `web/.env.local` `PUBLIC_URL` (rerun prod-imessage), in `app/.env.local` `EXPO_PUBLIC_FALLBACK_API_URL`, and in Zapier.
4. App: delete `EXPO_PUBLIC_API_URL` from `app/.env.local` (it then uses `chin2.local:3000`, tunnel as fallback) and restart Expo (`REACT_NATIVE_PACKAGER_HOSTNAME=chin2.local npx expo start --lan --port 8081 --clear` in `app/`).
To go back to production: stop `:3000`, `db-copy local-to-cloud`, start the relay, restore the Vercel URLs.

## 31. Two-phone stage demo: Find + bump ready in one command (Sun ~12:30pm ET)
- **Run before each demo:** `npx tsx scripts/demo-ready.mts --reset` (production; `--url http://localhost:3000` for the Mac). It calls `POST /api/dev/demo-ready` (`web/lib/demo-ready.ts`, demo key required on Vercel): a live, unpinned Maya event "HackAI x Stan meetup" until midnight Toronto (inserted directly, so no fan texts), vaibhav + Liam checked in, Liam unhidden on the projector graph, and with `--reset` everything between vaibhav and Liam forgotten (edge + photo, paired bumps, beacons, UWB tokens, stand-ins, walkers, nudges, intros), so the next bump is a brand-new match.
- **Phone 2 = Liam, no Google:** the first screen shows "Demo phone · sign in as Liam" when the build has `EXPO_PUBLIC_DEMO_KEY`. `POST /api/dev/demo-login` always needs `x-demo-key` (on the Mac too) and only works for `DEMO_PARTNER` (default `liam`; others 403). It issues a fresh device secret, so the latest phone to tap it is Liam.
- **Verified on production (scratch test, cleaned up with --reset):** demo login, Liam sees the event, check-in, vaibhav on Liam's radar (vibe 59, not a friend), Find ping + locate, UWB token swap, stand-in bump pairs Liam with vaibhav (~360 ms). Key guards: no key → 404, other username → 403.
- **Phones:** new iPhone 18 Pro Max (`00008160-00123D4E3E28000A`) has Developer Mode on and the dev build (team SLH2FAXT7G profile now lists it; expires Dec 12).
- **Aarav (Sun ~1:10pm):** the new iPhone's Google account "J" was renamed to `aarav` / Aarav, made a Maya fan (`creator_id`), and checked in. `DEMO_PARTNERS` (default `liam,aarav`) are all checked in and reset by `demo-ready`.

## 32. Disconnect (Sun ~1:15pm ET)
- People tab → tap a friend → "Disconnect from <name>" (confirm alert). `DELETE /api/connect/:id` (`web/app/api/connect/[id]/route.ts`): deletes our edge (+ bump photo and its R2 object), beacons and UWB tokens between us, and PENDING_BRIDGE intros between us; drops both 2nd-degree caches; emits `unedge` (projector refetches its graph, no ticker line). 404 `not_connected` if we weren't. Tested on production (bump → disconnect → gone from /api/graph; repeat → 404; signed out → 401).

## 33. Standalone Release build on the phones: no cable, no Metro (Sun ~1:30pm ET)

The dev build loads its JS from Metro (`http://chin2.local:8081`), so it dies off the cable. For the stage demo both phones run a **Release** build with the JS bundle embedded, talking straight to Vercel. Same bundle id (`app.viberater.dev`), so installing over the dev build keeps the SecureStore login.

- Demo helpers no longer need `__DEV__`: the Bump tab's stand-in / simulate / "met someone" buttons, the Find screen's "▸ dev" toggle and the bump-snap failure reason show when `hasDemoKey` (`EXPO_PUBLIC_DEMO_KEY` set) is true. "Demo phone · sign in as Liam" was already on `hasDemoKey`.
- `EXPO_PUBLIC_*` come from `app/.env.local` and are inlined at bundle time (the Xcode "Bundle React Native code and images" phase runs Expo's export with that env). Change `.env.local` → rebuild.

Rebuild + reinstall (phones plugged in, or reachable over network pairing):
```bash
cd app/ios
xcodebuild -workspace VibeRater.xcworkspace -scheme VibeRater -configuration Release \
  -destination 'generic/platform=iOS' -derivedDataPath build/dd-release \
  DEVELOPMENT_TEAM=SLH2FAXT7G -allowProvisioningUpdates build
APP=build/dd-release/Build/Products/Release-iphoneos/VibeRater.app
xcrun devicectl device install app --device 00008160-00123D4E3E28000A "$APP"   # iPhone 18 Pro Max (aarav)
xcrun devicectl device install app --device 00008150-00125CA914F2401C "$APP"   # iPhone 17 Pro (vaibhav)
```
Back to dev build + Metro for development: rebuild Debug (`xcodebuild ... -configuration Debug -derivedDataPath build/dd`, or `npx expo run:ios --device`) and install it the same way, then start Metro from `app/` with `REACT_NATIVE_PACKAGER_HOSTNAME=chin2.local npx expo start --lan --port 8081`. The Release build ignores Metro entirely. Provisioning profile expires Dec 12: rebuild after that.

## 34. The fan offer: "join → 20% off" everywhere (Sun ~2pm ET)

One wording, from `shared/src/offer.ts` (the product video matches it):
- Long `offerLong(creator)`: "Join Maya's community on Vibe-Rater and get 20% off at her event."
- Badge `OFFER_BADGE`: "🎟️ 20% off for Vibe-Rater members"
- SMS `offerSms(event)`: "Join on Vibe-Rater → 20% off at <event | her next meetup>"
- Default perk `OFFER_PERK` = "20% off at the event" (lures.perk_title). `createEvent` uses it when the creator sets no perk.

Perk logic: joining + checking in unlocks it (`checkIn` inserts `perk_claims`). The bump photo is the bonus: warm intro + one text per pair per event ("📸 You + Liam at … Your Vibe-Rater member perk: 20% off at …"), deduped on `edges.photo_lure_id`, so `resetPair` (which deletes the edge) re-arms it. "perks unlocked" counts now read "got 20% off".

Where it shows: welcome text (offer right after the greeting, before the hook), link text, event-drop text, check-in nudge ("your 20% off is in there too"), /get (red offer card + ticket says 20% off; no-token page uses STAN_CREATOR's name), /stage header chip, the app's welcome (both role screens), Events cards (badge, ticket line, "UNLOCKED" card after check-in), bump photo card + Bump tab, creator dashboard event card. Prod: the demo lure "HackAI x Stan meetup" perk_title was changed from "20% off Maya's Vibe Pass Pro" to OFFER_PERK and its existing check-ins backfilled into perk_claims.

## 35. Stanley inbound: Vibe-Rater pushes recaps INTO Stanley (Sun ~2:15pm ET, side session)
**What's real (researched Dec 6):**
- **Stanley MCP: REAL, and writable.** `https://xapi.getstanley.ai/mcp` returns 401 with a standard OAuth pointer. Its metadata (`https://xapi.getstanley.ai/.well-known/oauth-authorization-server`) lists:
  - consent page `app.getstanley.ai/mcp/consent`, token endpoint `/oauth/token`
  - PKCE S256, public clients (`none`), dynamic registration, **Client ID Metadata Documents**
  - scopes `chat` and `publish`
  
  Product Hunt (Stanley for X) lists the server. It's a server Stanley *exposes*; nothing shows Stanley *consuming* someone else's MCP server. The tool list is only visible after login.
- **Texting: REAL but per account.** iMessage/SMS/WhatsApp/Telegram are connected under Stanley → Integrations. No shared number is published; Stanley knows you by your own number/handle. So a text only lands in your Stanley if it comes from *your* number.
- **Not found:** an email-in address (only support email), Brain sources that take a URL/RSS (unclear), Zapier/Make/n8n actions for Stanley.

**Built (deployed to Vercel):**
- **Route 1, MCP** (`web/lib/stanley-oauth.ts`):
  - On `/creator` → "Connect Stanley (MCP)": OAuth + PKCE, scope **`chat` only** (never `publish`).
  - Our client_id is the CIMD URL `/api/stanley/oauth/client`, so nothing is registered with Stan. `STANLEY_CLIENT_ID` overrides it if they ever refuse CIMD.
  - Callback: `/api/stanley/oauth/callback`, which checks state + `iss`.
  - Tokens are sealed with AES-256-GCM (key from `HASH_PEPPER`) in `stanley_links`, with auto-refresh.
  - Push = Streamable HTTP JSON-RPC: initialize → tools/list → `pickTool` → tools/call.
  - `pickTool`: prefers brain/memory/note tools, then chat/message tools. It never picks anything matching publish/post/schedule/delete. Text argument: message/text/content/prompt/… .
  - Stanley's reply text is stored on `stanley_sends.reply` and shown on the dashboard.
- **Route 2, text** (`web/lib/stanley-send.ts`): "Stanley settings" holds the number you text Stanley on.
  - **"Text Stanley from my phone"**: an `sms:` link prefilled with the recap. The creator's own phone sends it, so it works for every creator.
  - **"Send to Stanley now"**: goes through `sendSms` (outbox + Mac relay). Stanley sees it from the relay Mac's iMessage account, which is the user's own in the demo.
- **Auto-recap:** `after(() => recapAfterEnd(lure))` on "End" (web page + `POST /api/creator/events/<id>`). It goes out once per event (unique index) and can be switched off.
- **App:** `GET/POST /api/creator/stanley` (save / send / connect / disconnect; GET = status + preview + `textFromPhone`).
  - `app/src/components/stanley-card.tsx` sits at the bottom of the creator screen.
  - **Needs a Release rebuild** to reach the phones.
- **What Stanley gets** (~850 chars by text; MCP adds the full briefing, ~4.4k):
  - event totals (showed up, photos, perks)
  - what the room was into
  - top interests of all fans, with lift
  - 3 post ideas
  - up to 3 signed bump-photo links (no names; skips `stage_hidden` people; toggle "include photos")
  - the 7-day briefing link
  
  Aggregates only, `MIN_SLICE` 3. Checked: 0 of 13 attendees' names/usernames/phones appear in the text.
- **DB:** migration `0024_stanley_link.sql` (`stanley_links`, `stanley_oauth`, `stanley_sends`), applied to cloud + local. `0023_lure_cohost` was also applied to the cloud then, because the deployed working tree needs it.

**Verified:**
- dry run on prod data (Maya)
- MCP client against our own `/api/mcp` as a stand-in: initialize + tools/list OK, `pickTool` correct, no-chat-tool path handled
- text route with a +1555 number: saved, sent as simulated, 60 s throttle, recap once per event, auto-recap off respected; cleaned up
- prod: client doc 200, callback 400 on bad/missing state, `/api/creator/stanley` 401 without auth, `/creator` shows the panel
- the authorize URL lands on Stanley's real login page

**Not verified:** the consent screen after login and Stanley's real tool names (needs a Stanley account); a real text to Stanley.

**To connect your Stanley:** `/creator?key=…` → "Send to Stanley 📤" → **Connect Stanley (MCP)** → sign in to Stanley → approve. Or open "Stanley settings", put in the number Stanley texts you from, and Save; then use "Text Stanley from my phone" or "Send to Stanley now".
