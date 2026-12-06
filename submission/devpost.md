# Vibe-Rater

**Tagline (≤ 200 chars):** Bump phones with someone new, see who they know that you'd click with, and get vouched in. For Stan creators: a lead magnet that becomes a room of fans who actually meet.

Every good conversation at a hackathon ends the same way: "Can I get your LinkedIn?" It's the safe thing to say, and it kills the vibe. It's hard to be funny or informal in a professional setting, and a LinkedIn connection tells you nothing about whether you'd actually click, or who else you should meet.

So instead: **"Can I get your Vibe-Rater?"** You bump phones and see who *they* know that you'd get along with. Want an intro? Your friend gets a text, replies YES, and you both get a warm intro.

It's also built for Stan creators: a free lead magnet turns into a room of fans who actually meet each other.

---

## Inspiration

Creators on Stan have huge audiences, but their fans almost never meet each other. Someone grabs a freebie, gets an email, and that's it. I wanted the lead magnet to be the front door to something that happens in a real room. And I wanted networking to feel less like networking.

## What it does

1. A fan comments VIBE on a creator's story, gets the Vibe Pass from Stan's AutoDM and fills it in.
2. They get an iMessage like "17 people in Maya's crew are into desi & bollywood like you", plus a ticket: 20% off at her event for joining.
3. They sign in with Google and sync YouTube, Spotify and a few others. That becomes a 48-number vibe.
4. At the event they check in and see who in the room shares their vibe.
5. **Find My Vibe-Rater:** the phone's ultra-wideband chip points you to them, down to the centimetre. Or flash their screen.
6. Bump phones to connect, then take a photo together within 20 seconds. The photo lands on the projector wall and unlocks the creator's perk.
7. Your new friend's friends show up blurred, with a score and what you share. Ask for a vouch, and when they reply YES by text, it unblurs.

Creators get a dashboard: drop an event that texts every fan, split the room into colour pods of strangers who'd click, see Audience DNA (what their fans are into), and send a recap with post ideas straight to Stanley. Every bump photo is UGC they can repost.

## The SetDM angle

SetDM is my startup (it existed before this hackathon). It's an AI DM setter that runs comment-to-DM for creators and books sales calls; one client did $354K in 6 months with it.

The two fit together. SetDM can send the Vibe Pass in the DM. And Vibe-Rater knows who actually shows up, bumps, takes photos and gets vouched for, which is a strong signal for who'd buy a high-ticket offer. With the fan's opt-in, that list and what each person is into can brief SetDM on who to message and what to talk about, and get them on a sales call.

## How I built it

- **App:** Expo (React Native), plus a custom Swift module for Apple's Nearby Interaction (UWB) and ARKit.
- **Backend:** Next.js on Vercel, Supabase Postgres with pgvector, Cloudflare R2 for photos.
- **Texts:** a Postgres outbox drained by an iMessage relay running on a Mac.
- **Data in and out:** Composio for Google, YouTube, Spotify and Strava. Zapier for Stan. Stanley's MCP server for sending recaps.
- **AI:** Claude (via OpenRouter) maps channels and artists onto the 48 interests and writes intro openers, Audience DNA and post ideas. Everything has a non-AI fallback.

## Technical bits

- **Vibe Score.** Centered cosine similarity on the 48-dim vectors (subtract the crowd average, so "everyone likes Drake" doesn't count), curved and scaled to 88, with a penalty for thin profiles. Then up to 18 points for rare things you share: log₂ of how rare each one is, rarest first, each next one worth 0.6×. A median pair lands around 35, a great match around 89.
- **Privacy.** Matching runs on the 48-number vibe plus peppered hashes of what you share, so the match itself doesn't need your raw taste; the phone turns shared hashes back into names. What you sync is saved to your profile so re-syncs work, and a Privacy Receipt screen shows exactly what's stored.
- **Bump pairing.** One Postgres function with an advisory lock pairs two bumps within ±1.5 s of server time and 2 km. Phone clocks aren't trusted.
- **UWB.** Discovery tokens are swapped through the server, only between two people checked in to the same event, and expire after 2 minutes. Newer iPhones don't give a direction without camera help, so the module runs ARKit and works out the angle from the other phone's position.
- **Texting.** Rows are claimed with `FOR UPDATE SKIP LOCKED` and a lease, retried with backoff and acked idempotently, so nothing sends twice.
- **Scale.** With 50,000 test users, the People graph answers in a median of 21–45 ms.

## Challenges I ran into

- UWB gave me distance but no arrow on the first two-phone test. The ARKit trick above fixed it.
- Testing a two-person app alone. I built a "stand-in" that bumps back through the real pairing path.
- The venue Wi-Fi blocked phone-to-laptop traffic and dropped database connections, so I moved everything to Vercel and Supabase and the phones run a standalone build.
- There's no public Stan or Stanley API. Zapier covers Stan, and for Stanley I found its MCP server.

## Accomplishments that I'm proud of

- The whole loop works on real phones in production, and people at the hackathon used it: real bumps, real photos on the projector.
- Find with an arrow, accurate to the centimetre.
- Solo, in one weekend.

## What I learned

- The hard part of meeting people through people you know is consent, not the graph.
- Every API has a surprise. Build fallbacks from hour one.
- A two-person product needs a one-person demo mode.

## What's next

- Pilot with SetDM's creator clients.
- On-device matching, so raw taste never leaves the phone.
- The App Store.

## Built with

`expo` · `react-native` · `swift` · `nearby-interaction` · `arkit` · `expo-router` · `react-native-reanimated` · `expo-camera` · `three.js` · `@react-three/fiber` · `next.js` · `typescript` · `vercel` · `supabase` · `postgresql` · `pgvector` · `cloudflare-r2` · `composio` · `google-calendar-api` · `gmail-api` · `youtube-data-api` · `spotify-web-api` · `strava-api` · `openrouter` · `claude` · `mcp` · `imessage` · `stan` · `zapier`

## Links

- Live: https://viberater-three.vercel.app (projector: /stage)
- Repo: https://github.com/gigabite-pro/viberater
- Video: (YouTube link)
