# Vibe-Rater

**Tagline (≤ 200 chars):** Bump phones with someone new, see who *they* know that you'd click with, and get vouched in. For Stan creators, it turns a lead magnet into a room of fans who actually meet.

Every good conversation at a hackathon, a meetup or a conference ends the same way: **"Can I get your LinkedIn?"** It's the safe, professional thing to say, and it kills the vibe. It's hard to be funny or informal in a professional setting. And a LinkedIn connection says nothing about whether you'd actually click, or who else you should meet.

So instead: **"Can I get your Vibe-Rater?"** Bump phones with someone you just met, and see who *they* know that you'd actually click with. Ask your friend to vouch you in by text. When they reply YES, the match unblurs and you both get a warm intro with a real opener.

For creators, it turns a free Stan lead magnet into a room full of fans who find each other IRL, and every meetup into content and a sale on their Stan store.

---

## Inspiration

The theme was "reach people through those you already know." Most apps answer that with a contact list and a search box. That's not how it works in real life. You meet someone at an event, you hit it off, and the people worth meeting next are the ones *they* know. But you have no idea who those people are, and asking "who do you know that I'd like?" is awkward.

At the same time, Stan creators have big audiences and almost no way to turn them into a community that meets IRL. A fan grabs a freebie, gets an email, and that's the end of it. I wanted the creator's lead magnet to be the front door to something that happens in a real room.

So: make the bump the handshake, make the friend the bridge, and make the creator the host.

## What it does

**The loop, from a fan's point of view:**

1. **A creator's Stan lead magnet is the front door.** Maya (the demo creator) posts a story; a fan grabs her free "Vibe Pass" on Stan with their name, phone, email and their #1 artist or creator right now.
2. **They get a text with a reason to download.** Stan → Zapier → the Vibe-Rater webhook → iMessage. The text is personal: "3 people in Maya's crew love what you love", a blurred teaser page, and a ticket to her next meetup.
3. **Continue with Google.** The same email they gave Stan signs them into the account Stan already created, so Maya is already their first connection.
4. **Sync your vibe from real data.** YouTube subscriptions, Spotify top artists and songs, Gmail *receipts* (Ticketmaster, Eventbrite, DICE, Resy and more, counted by sender only), Strava, Letterboxd, Hevy and more. Google Calendar suggests "people you've already met" who are on Vibe-Rater.
5. **The creator drops an event.** Every fan gets a text. At the venue, "I'm here" opens a **vibe radar**: everyone checked in, your score with each of them and what you share. The best *new* person headlines it, and you both get a nudge.
6. **Find My Vibe-Rater.** Tap someone on the radar and their phone guides you to them. On iPhone 11+ it uses the **ultra-wideband chip** (Apple Nearby Interaction): live distance to ~10 cm and an arrow, with hot/cold haptics. Anywhere else it falls back to GPS and compass. "Flash" lights up their screen so you can spot them in a crowd. The person being found doesn't have to do anything.
7. **Bump.** Clink phones. The server pairs the two bumps by its own clock (±1.5s, same event), and you're connected.
8. **Snap (optional).** You get 20 seconds to take a photo together. Skipping it changes nothing. Taking it makes that person a **warm** bridge for future intros, and at a creator event it **unlocks the creator's perk**, a link straight to a Stan product. The photo lands on the room's **projector wall** live.
9. **Vibe Pods.** The creator taps "Pod time" and everyone in the room is split into colour pods of ~4 strangers with the most in common, plus a topic to talk about. Your phone turns your pod's colour so you can find each other.
10. **See their people, blurred.** Your new friend's friends show up as frosted 2nd-degree cards with a Vibe Score and what you share ("you both love Past Lives"), but not who they are.
11. **Ask for a vouch.** One tap texts your friend: "Reply YES / NO." They say YES, the card unblurs live, and both of you get an intro text with an opener written from what you actually share.
12. **Walk up to someone new.** "Can I get your Vibe-Rater?" Repeat. (And if a connection isn't for you, you can disconnect at any time.)

**For the creator (in the same app, one switch away):** drop events with a check-in radius and a photo perk that points at a Stan product, run Pod time, watch who's here, photos taken and perks unlocked live, and see **Audience DNA**: what your fans are actually into, with Stan product ideas. **Stanley integration:** Stan's AI head of content gets a briefing of your audience's tastes (paste-in, MCP server or REST) so it can suggest the next posts.

**Every meetup is UGC.** Each bump photo is a real, tagged moment of two fans meeting at a creator's event: UGC the creator can repost, which brings the next wave of comments, which brings new fans into the loop.

## The SetDM angle: from a room of fans to booked sales calls

**SetDM** is my startup (built before this hackathon, not part of this submission). It's an AI Instagram DM setter: it runs the comment-to-DM conversation for creators in their own voice and books people onto sales calls. Its client results are public on setdm.app (for example $354K in 6 months for @thomaslee_fit, and $0 → $300K/month for @lukeproof).

Vibe-Rater and SetDM fit together at both ends of the funnel:
- **The front door:** SetDM already sends the DM when a fan comments, so it can send the Vibe Pass too. Every comment-to-DM funnel becomes the front door to an IRL community.
- **Finding high-ticket clients:** Vibe-Rater knows who actually shows up. Fans who check in, bump, snap photos, claim perks and get vouched in, plus what they're into, are the strongest buying signals a creator can get. Vibe-Rater can rank the fans most likely to buy a high-ticket offer (coaching, a mastermind, a premium program), with the fan's opt-in.
- **Curating SetDM's conversations:** that list, and what each person cares about, briefs SetDM on who to message and what to talk about. SetDM then opens a warm, personal conversation and gets them on a sales call. A creator's meetup turns into booked calls, not just good vibes.
- **First customers:** pilot with SetDM's creator clients, who already trust the comment-to-DM step.

**Privacy you can actually see.** The phone hashes every item you share (artists, channels, clubs, films) before upload, and the server stores a peppered HMAC of each hash. Matching runs on a **48-number Vibe Vector** plus those hashes: the server knows *that* you two match, not *why*. Your phone decodes the shared hashes back into names. A **Privacy Receipt** screen shows exactly what was uploaded. Location for Find is shared only with people at the same live event, and only while it's on.

## How I built it

- **Mobile:** Expo (SDK 58, Expo Router), React Native, Reanimated, expo-sensors for the accelerometer bump, expo-haptics and custom sounds everywhere, expo-camera for the 20-second snap. A 3D "vibe constellation" with three.js and `@react-three/fiber/native` on expo-gl.
- **Find My Vibe-Rater:** a custom Expo native module in Swift wrapping **Apple Nearby Interaction**. Discovery tokens are swapped through the server, addressed to one person at the same live event and expiring after two minutes. On iPhone 14 and newer the UWB chip gives no direction without camera assistance, so the module runs its own ARKit session and computes the azimuth from the peer's world transform.
- **Web + API:** Next.js 15 App Router on **Vercel**: ~70 API routes, the creator dashboard, the `/get` teaser page and the `/stage` projector.
- **Data:** Supabase Postgres with **pgvector `vector(48)`**. Scoring is centered cosine similarity plus a rarity bonus for shared hashes. Bump pairing is one atomic Postgres function. Load-tested at 50,000 users: the People graph answers in a median of 21–45 ms.
- **Texting in production:** the server queues texts in an outbox, and a small relay on a Mac sends them over iMessage and forwards replies (leases, retries with backoff, idempotent acks). Hosted iMessage APIs can plug in as another transport.
- **Photos:** Cloudflare R2, served through short-lived signed links.
- **Real data via Composio:** Google sign-in, Calendar, Gmail (metadata only), YouTube, Spotify and Strava through Composio's REST API. Letterboxd, Hevy and Duolingo come in directly.
- **LLM:** Claude via OpenRouter, JSON-schema output, behind stateless routes: map a long tail of channels/artists onto the 48 interests, write intro openers, Audience DNA and Stanley content ideas. Every call has a template fallback.
- **Stan:** a real Stan "Vibe Pass" lead magnet → Zapier "New Customer" → Webhooks by Zapier → `POST /api/webhooks/stan`.
- **Design:** "Duolingo energy, not vibe-coded." Ink on paper, one tomato accent, chunky press-down buttons, haptics on every win, and **Puck**, a round radar mascot.

## Technical deep dive

**Architecture.** Expo app (iOS, standalone build with a Swift native module) → Next.js 15 on Vercel (~70 route handlers, Node runtime) → Supabase Postgres + pgvector. Photos in Cloudflare R2. Texts go out through a Postgres outbox drained by an iMessage relay on a Mac. Stan comes in through Zapier webhooks; Google, YouTube, Spotify and Strava through Composio. The architecture diagram is in the gallery.

**The Vibe Vector and Vibe Score.** Every person is a 48-dimension interest vector (`vector(48)` in pgvector). A long tail of channels, artists and receipt senders is mapped onto those 48 interests (Claude via JSON-schema output, with a lookup-table fallback). Similarity is **centered cosine**: the population centroid is subtracted before comparing, so "everyone likes Drake" doesn't make two people look alike. The score is

- `t = clamp((S − (−0.45)) / 1.45, 0, 1)^0.65`, `Base = 88 · t · K`, where `K = 1 − 0.25 · (1 − confidence)` penalises thin profiles;
- `Rarity = min(18, Σ itemᵢ · 0.6ⁱ)` over shared items, rarest first, where `item = min(9, 2.5 · log₂(totalUsers / usersWithIt))`;
- `Score = min(99, round(Base + Rarity + 3 if you're at the same event))`.

Calibrated on 903 real pairs: the median pair lands ~35 and a typical best match ~89, with no pile-up at 99.

**Privacy by construction.** The phone hashes every shared item (`clientHash`) before upload, and the server stores a peppered HMAC of that hash. Shared-item overlap is computed on peppered hashes in SQL. The server returns *positions* of shared hashes, and the phone decodes them back into names from its own local list. A leaked database is 48 floats plus unreadable hashes per person.

**Bump pairing.** Each phone posts its accelerometer peak (≥ 2.2 g) with optional location. One Postgres function takes a per-scope advisory lock, inserts the bump, and pairs it with the closest unpaired bump from someone else within ±1.5 s of *server receive time* and 2 km. It creates the connection atomically. The first phone in long-polls for up to 2 s for its partner. Phone clocks are never trusted.

**Find My Vibe-Rater (UWB).** A custom Expo module wraps `NISession`. Each phone serialises its `NIDiscoveryToken` (NSKeyedArchiver, base64) and posts it to `/api/find/:id/uwb`, addressed to one person. The server only hands it over if both are checked in to the same live event, tokens go stale after 2 min and are swept after 10. The person being found runs a responder that answers automatically. On iPhone 14+ the chip gives distance but no direction without camera assistance, so the module runs its own ARKit world-tracking session and computes the azimuth from `worldTransform(for:)` against the camera pose. With no UWB, it falls back to GPS + compass, then to "Flash their screen".

**Vibe Pods.** Greedy grouping on centered cosine into pods of ~4, with a −0.35 penalty for pairs who already know each other (strangers first). Each pod gets a colour and the topic its members share most.

**Production texting.** The server never talks to Messages.app. It writes to an `outbox` table. A relay on a Mac claims rows with `FOR UPDATE SKIP LOCKED` and a lease, sends over iMessage (AppleScript with arguments passed separately, so text can't inject script), and acks idempotently. Failures retry with backoff (15 s / 1 m / 4 m / 16 m). A local sent-ledger means a re-delivered row is re-acked, never sent twice. Replies are read from `chat.db` and forwarded to the same inbound handler.

**Scale.** Load-tested with 50,000 synthetic users: the People graph (friends + blurred 2nd degree + scores) answers in a median of 21–45 ms, from one SQL query per person with a short per-user cache and indexes on the connection pairs.

## Challenges I ran into

- **UWB with no direction.** Ranging worked on the first two-phone test, but there was no arrow: newer iPhones need camera assistance for direction. I added an ARKit session to the native module and compute the angle myself.
- **Testing a two-person app alone.** I built a demo "stand-in": arm a person for 60 seconds and your next real bump pairs with them through the exact same pairing path, plus a "walk toward me" mode for Find.
- **The venue Wi-Fi.** It blocked phone-to-laptop traffic and silently dropped database connections. I moved everything to Vercel and Supabase, and the phones now run a standalone build with no laptop in the loop.
- **Free iMessage in production.** A serverless server can't drive Messages.app, so I built an outbox plus a Mac relay that survives restarts and never sends twice.
- **APIs that don't exist.** No public Stan or Stanley API, LinkedIn gives name and email only, Goodreads' API is gone. I used Zapier for Stan, Gmail receipts for the rest, and an MCP server plus a briefing for Stanley. No scraping.
- **YouTube quota and Spotify's 2026 dev-mode rules.** I recover the last good result and fall back gracefully.

## Accomplishments that I'm proud of

- The whole loop works end to end on real phones against production: Stan lead → text → app → sync → event → Find → bump → photo → perk → pods → blurred 2nd degree → vouch by text → intro.
- Real people used it at the hackathon: real bumps, bump photos on the projector wall and 90 texts sent.
- Centimetre-level Find with an arrow, using the phone's UWB chip.
- A privacy model I can explain in one sentence and show on one screen.
- A creator perk that turns a photo with a stranger into a sale on Stan.
- Solo, in one weekend.

## What I learned

- The hard part of "reach people through people you know" isn't the graph, it's consent. Showing *that* a match exists without revealing *who* is what makes the vouch feel safe.
- Every third-party API has a surprise. Build fallbacks from hour one, and the demo survives.
- A two-person product needs a one-person demo mode.
- Write the privacy pitch from the code, not the other way round.

## What's next

- Pilot with SetDM's creator clients: SetDM sends the Vibe Pass in the DM, Vibe-Rater runs their next meetup, and the fans who show up become SetDM's warmest high-ticket conversations.
- **On-device inference** so raw taste never leaves the phone, and **private set intersection** for matching.
- Ticketing and sponsored pods for creators, and a deeper Stanley integration if Stan opens an API.
- Ship to the App Store.

## Built with

`expo` · `react-native` · `swift` · `nearby-interaction` · `arkit` · `expo-router` · `react-native-reanimated` · `expo-camera` · `three.js` · `@react-three/fiber` · `next.js` · `typescript` · `vercel` · `supabase` · `postgresql` · `pgvector` · `cloudflare-r2` · `composio` · `google-calendar-api` · `gmail-api` · `youtube-data-api` · `spotify-web-api` · `strava-api` · `openrouter` · `claude` · `mcp` · `imessage` · `stan` · `zapier`

## Links

- Live: https://viberater-three.vercel.app (projector: /stage)
- Repo: https://github.com/gigabite-pro/viberater
- Video: (YouTube link)
