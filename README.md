# Vibe-Rater

**"Can I get your Vibe-Rater?"** instead of "Can I get your LinkedIn?"

Bump phones with someone you just met and see who *they* know that you'd actually click with. Ask your friend to vouch you in by text; when they reply YES, the match unblurs and you both get a warm intro. For Stan creators, it turns a free lead magnet into a room of fans who actually meet.

Built solo for HackAI x Stan (Toronto, Dec 2026).

- **Live:** https://viberater-three.vercel.app (the projector view is at [/stage](https://viberater-three.vercel.app/stage))
- **Devpost write-up:** [submission/devpost.md](submission/devpost.md)

![The app at an event: 20% unlocked, Find My with UWB, and the other phone being found](submission/gallery-real/05-event-find.jpg)

## The loop

1. A fan comments VIBE on a creator's story. Stan's AutoDM sends the Vibe Pass and they fill it in.
2. Zapier hands the lead to Vibe-Rater, which texts them over iMessage: "17 people in Maya's crew are into desi & bollywood like you", plus a ticket with 20% off at her event for joining.
3. They sign in with Google and sync YouTube, Spotify and more. That becomes a 48-number vibe.
4. At the event they check in and see who in the room shares their vibe.
5. **Find My Vibe-Rater:** the phone's ultra-wideband chip points you to them, to the centimetre.
6. Bump phones to connect, then snap a photo in 20 seconds. It lands on the projector wall and unlocks the creator's perk.
7. Your new friend's friends show up blurred. Ask for a vouch; when they reply YES, it unblurs.

Creators get a dashboard: drop events that text every fan, split the room into colour pods, see Audience DNA, and send a recap with post ideas to Stanley.

## How it works

**Bump.** Each phone listens for a clink (≥ 2.2 g) or a "Tap to bump" press. The server timestamps every bump when it arrives, since phone clocks can't be trusted. One Postgres function (`pair_bump`) takes an advisory lock and pairs the closest unpaired bump from someone else within ±1.5 s and 2 km, creating the connection in the same transaction.

**Find My.** A custom Expo module in Swift wraps Apple's Nearby Interaction. Discovery tokens are swapped through the server, only between two people checked in to the same live event, and go stale after 2 minutes. iPhone 14 and newer give no direction without camera help, so the module runs ARKit and computes the angle from the other phone's position. Without UWB it falls back to GPS and compass, plus "Flash their screen".

**iMessage.** The server never touches Messages.app. It writes texts to a Postgres `outbox`; a relay on a Mac claims rows with `FOR UPDATE SKIP LOCKED` and a lease, sends them over iMessage, and acks idempotently, so nothing goes out twice. Replies are read from the Mac's `chat.db` and forwarded back ("VIBE" → your link, "YES 7" → a vouch).

**Vibe Score** ([shared/src/score.ts](shared/src/score.ts)). Centered cosine similarity on the 48-dim vectors (the crowd average is subtracted, so popular stuff doesn't make everyone look alike), curved and scaled to 88 with a penalty for thin profiles, plus up to 18 points for rare things you share (log₂ of rarity, rarest first, each next one × 0.6), +3 at the same event, max 99. A median pair lands around 35, a great match around 89.

**Privacy.** Matching runs on the vibe vector plus peppered hashes of what you share. The phone hashes items before upload and decodes shared ones back into names. Synced taste is saved to your profile so re-syncs work, and a Privacy Receipt screen shows exactly what's stored.

![Architecture](submission/gallery-real/03-architecture.jpg)

## Stack

- **App** (`app/`): Expo SDK 58, React Native, Expo Router, Reanimated, three.js / react-three-fiber, expo-camera, a Swift Nearby Interaction module (`app/modules/nearby-interaction`).
- **Server** (`web/`): Next.js 15 on Vercel, postgres.js, ~70 route handlers, the creator dashboard, the `/get` teaser and the `/stage` projector.
- **Shared** (`shared/`): the 48 interests, the Vibe Score and hashing, used on both the phone and the server.
- **Data:** Supabase Postgres + pgvector (`supabase/migrations`), Cloudflare R2 for photos.
- **Integrations:** Composio (Google, YouTube, Spotify, Strava), Zapier (Stan), Stanley's MCP server, Claude via OpenRouter (with non-AI fallbacks).
- **Video:** Remotion (`video/`).

## Running it

```bash
npm install
```

- **Server:** copy the env names from [DEPLOY.md](DEPLOY.md) into `web/.env.local`, apply migrations with `npx tsx scripts/migrate.mts`, then `npm run dev` in `web/`.
- **App:** `npx expo start` in `app/` (Expo Go works for most of it; Find My with UWB needs a dev or Release build from Xcode).
- **iMessage relay:** `scripts/imessage-relay.command` on a Mac with Full Disk Access (see CONTEXT.md §29).
- **Demo setup:** `npx tsx scripts/demo-ready.mts` makes sure there's a live event with the demo accounts checked in.

[CONTEXT.md](CONTEXT.md) is the full build log: every decision, test and fallback.

## SetDM

SetDM is my startup (it existed before this hackathon): an AI DM setter that runs comment-to-DM for creators and books sales calls. Vibe-Rater fits in front of and behind it: SetDM can send the Vibe Pass, and the fans who show up, bump and get vouched for are the warmest high-ticket leads for SetDM to talk to (with their opt-in).
