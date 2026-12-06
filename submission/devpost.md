# Vibe-Rater

**"Can I get your Vibe-Rater?"** Bump phones with someone you just met, and see who *they* know that you'd actually click with. Ask your friend to vouch you in by text. When they reply YES, the match unblurs and you both get a warm intro with a real opener.

For creators, it turns a free Stan lead magnet into a room full of fans who find each other, and into a perk that sells their next Stan product.

---

## Inspiration

The theme was "reach people through those you already know." Most apps answer that with a contact list and a search box. That's not how it works in real life. You meet someone at an event, you hit it off, and the people worth meeting next are the ones *they* know. But you have no idea who those people are, and asking "who do you know that I'd like?" is awkward.

At the same time, Stan creators have big audiences and almost no way to turn them into a community that meets IRL. A fan buys a course, gets an email, and that's the end of it. We wanted the creator's lead magnet to be the front door to something that happens in a real room.

So: make the bump the handshake, make the friend the bridge, and make the creator the host.

## What it does

**The loop, from a fan's point of view:**

1. **A creator's Stan lead magnet is the front door.** Maya (our demo creator) posts a story; a fan grabs her free "Vibe Pass" on Stan with their name, phone and email.
2. **We text them.** Stan → Zapier → our webhook. They get "Reply VIBE and I'll send your link" over iMessage (Twilio SMS as fallback). They reply, and the app link arrives.
3. **Continue with Google.** The same email they gave Stan signs them into the account Stan already created, and Maya is already their first connection.
4. **Sync your vibe from real data.** YouTube subscriptions, Spotify top artists and songs, Gmail *receipts* (Strava, Ticketmaster, DICE, Eventbrite, Resy and more, counted by sender only), plus Strava, Letterboxd, Hevy, Duolingo, step count and a "your field" picker. Google Calendar and sent mail suggest "people you've already met" who are on Vibe-Rater.
5. **The creator drops an event.** Maya creates "Vibe Night" on her dashboard. Every fan gets a text. At the venue, "I'm here" opens a **vibe radar**: everyone checked in, your score with each of them, and what you share. The best *new* person headlines it, and both of you get a nudge: "👀 Someone at Vibe Night shares your vibe on Film & TV (65% match)."
6. **Bump.** Clink phones. The server pairs the two bumps by its own clock (±1.5s, same event), and you're connected.
7. **Snap (optional).** Both phones get 20 seconds to take a photo together. Skipping it changes nothing. Taking it saves the moment on your connection, makes that person a **warm** bridge for future intros, and at a creator event it **unlocks the creator's perk**, a link straight to a Stan product ("20% off my course").
8. **See their people, blurred.** Your new friend's friends show up as frosted 2nd-degree cards with a Vibe Score and what you share ("you both love Past Lives"), but not who they are or why your friend knows them.
9. **Ask for a vouch.** One tap texts your friend: "Reply YES 7 / NO 7." They say YES, the card unblurs live in your app, and both of you get an intro text with an opener written from what you actually share.
10. **Walk up to someone new.** "Can I get your Vibe-Rater?" Repeat.

**For the creator:** a dashboard to drop events (optionally pinned to a location with a check-in radius), attach a photo perk that points at a Stan product, fill a demo room, and see live counts of who's here, photos taken and perks unlocked.

**Privacy you can actually see.** The phone hashes every item you share (artists, channels, clubs, films) before upload, and the server stores a peppered HMAC of each hash, so a leaked database can't be reversed with a dictionary without the pepper. Matching runs on a **48-number Vibe Vector** plus those hashes: the server knows *that* you two match, not *why*. Your phone decodes the shared hashes back into names. A **Privacy Receipt** screen shows exactly what was uploaded. We're honest about the limits: the taste you sync from Spotify/YouTube is saved to your profile, Gmail and Calendar are read for senders/attendees only and never stored, and hashing a small vocabulary is data minimization, not encryption.

## How we built it

- **Mobile:** Expo (SDK 58, Expo Router), React Native, Reanimated, expo-sensors for the accelerometer bump, expo-haptics everywhere, expo-camera for the 20-second snap. The Matches screen has a 3D "vibe constellation" built with three.js and `@react-three/fiber/native` on expo-gl: toon shading, inverted-hull ink outlines, drag to spin.
- **Web + API:** Next.js 15 App Router: ~40 API routes, the creator dashboard, the `/get` link page, and the projector stage.
- **Data:** Supabase Postgres with **pgvector `vector(48)`**. Scoring is centered cosine similarity (against a population centroid) plus a rarity bonus for shared hashes, calibrated on seed data so a median pair lands near 40 and a great match near 90. Bump pairing is one atomic Postgres function. Realtime goes through Supabase broadcast, with an `events` table so the projector can poll if Realtime drops.
- **Real data via Composio:** Google Calendar (identity + people you've met), Gmail (metadata only), YouTube, Spotify and Strava, all through Composio's REST API with plain `fetch`. Letterboxd (RSS), Hevy (Pro API key, used once and never stored) and Duolingo come in directly.
- **LLM:** Claude Opus 5.5 via OpenRouter, low effort, JSON-schema output, behind exactly two stateless routes: map a long tail of channels/artists onto the 48 interests, and write an intro opener. Inputs are never stored or logged. If the model fails, we fall back to a genre lookup table and a template opener.
- **Texting:** iMessage straight from a Mac (AppleScript send with arguments passed separately, so text can't inject script; replies read from `chat.db` read-only), then Twilio, then a simulated mode. One `handleInboundSms` handles YES/NO vouches, STOP, and the Stan VIBE → link flow.
- **Stan:** a real Stan "Vibe Pass" lead magnet → Zapier "New Customer" → Webhooks by Zapier → `POST /api/webhooks/stan`. The email is hashed so it lines up with the later Google sign-in.
- **Design:** "Duolingo energy, not vibe-coded." Ink on Paper, one Hot Tomato accent, Sunshine for warm. Chunky press-down buttons, haptics on every win, Bricolage Grotesque + JetBrains Mono, and **Puck**, a round radar mascot with eyes. No purple. No gradient text.

## Challenges we ran into

- **The venue Wi-Fi.** It blocked the phone from reaching the laptop, so dev ran over a USB cable on a link-local IP. Worse, it silently dropped database TCP connections and every query on them hung for ~10 minutes. We added a watchdog that pings the pool every 10s and swaps in a fresh one when it stalls.
- **YouTube quota.** Composio's managed YouTube app shares one Google quota across all its customers and hit `quotaExceeded` mid-afternoon. We now recover the user's last successful result from Composio's own execution logs, and cache the last good fetch on the phone.
- **Spotify's 2026 dev-mode rules.** Premium-only owners, a 5-user cap, and `genres` deprecated and often empty. The model now fills the genre gap.
- **APIs that don't exist.** LinkedIn gives name and email only, Goodreads' API is gone, Hevy profiles hide workouts from logged-out visitors, Beli has no API. We covered Beli and friends through Gmail receipts and replaced LinkedIn with a "your field" picker. No scraping.
- **Reading iMessage replies.** The reply watcher loaded once at server start and kept running stale code, so the first VIBE reply got no link. It now hands each message to an internal route that always runs current code.
- **Demoing a two-person app with one phone.** We built a dev "stand-in": arm a seeded person for 60 seconds and your next real bump pairs with them through the exact same `pair_bump` path, so the edge, events and photo moment are all real.
- **Privacy vs. usefulness.** We started with "nothing is ever stored" and changed our minds: saved taste makes re-syncs and the receipt honest. So we rewrote the pitch to match the code instead of the other way round.

## Accomplishments that we're proud of

- The whole loop works end to end on a real phone: Stan lead → text → app → sync → event → bump → photo → blurred 2nd degree → vouch by text → unblur → intro.
- Real data, not fixtures: on the demo account, 30 real YouTube channels and real Gmail receipts (Live Nation ×86, Eventbrite ×53, Ticketmaster ×9) shape the vibe.
- Free iMessage from a laptop, two-way, with no injection surface.
- A privacy model we can explain in one sentence and show on one screen.
- A creator perk that turns a photo with a stranger into a sale on Stan.
- Solo, in one weekend.

## What we learned

- The hard part of "reach people through people you know" isn't the graph, it's consent. Showing *that* a match exists without revealing *who* or *why* is what makes the vouch feel safe.
- Every third-party API has a surprise. Build placeholder modes and fallbacks from hour one, and the demo survives.
- Write the privacy pitch from the code, not the other way round.
- A good hackathon demo needs a one-phone mode.

## What's next

- **Find My Vibe-Rater:** Apple Nearby Interaction (ultra-wideband) for a live arrow and distance to your match in the room, with a Bluetooth hot/cold fallback. Designed, not built.
- **On-device inference:** move the two model calls to Qwen3-1.7B on the phone (llama.rn) behind the same interface, so raw taste never leaves the device.
- **Private set intersection** for matching instead of peppered hashes.
- **Double opt-in** for intro targets and SMS verification on sign-in.
- **Vibe Roulette:** one tap forms a 4-person group at an event with high pairwise scores and at least one trust path.
- **More creator tools:** deeper Audience DNA, a 24h event reminder, and a `GET /api/vibe-context` API (stubbed today) so DM tools can use what you share.
- More sources: Trakt, Hardcover, Hevy CSV import, and our own Google Cloud project for YouTube quota.
- Ship it to the App Store and run it at Stan's next creator meetup.

## Built with

`expo` · `react-native` · `expo-router` · `react-native-reanimated` · `expo-sensors` · `expo-haptics` · `expo-camera` · `three.js` · `@react-three/fiber` · `expo-gl` · `next.js` · `typescript` · `zod` · `supabase` · `postgresql` · `pgvector` · `composio` · `google-calendar-api` · `gmail-api` · `youtube-data-api` · `spotify-web-api` · `strava-api` · `openrouter` · `claude` · `imessage` · `applescript` · `twilio` · `stan` · `zapier` · `cloudflare-tunnel`

<!-- TODO before submitting:
  - Add the YouTube video link (≤ 2 min, horizontal) and the repo link.
  - Confirm the Audience DNA card and the /stage projector page landed before mentioning them in the video.
  - Swap in final counts of real users / edges from the weekend if you have them.
-->
