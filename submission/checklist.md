# Pre-demo checklist

Demos are **Sun Dec 6, 5:30–7pm** (4-minute slots). Finalists pitch again at 7:30pm. Devpost closes at **5:00pm**.

## Submission (before 5:00pm)

- [ ] Devpost write-up pasted from `submission/devpost.md`, TODO comment at the bottom resolved.
- [ ] Video: horizontal, **≤ 2:00**, uploaded to YouTube (unlisted is fine), link on Devpost.
- [ ] Repo link on Devpost (`github.com/gigabite-pro/viberater`) and pushed by you. No Claude co-author lines.
- [ ] `.env.local`, `stan-zapier.local.txt` and any keys are **not** in the repo (`git status` before pushing).
- [ ] Final Build-In-Public post is up **before judging** starts.

## T-60 min: machines

- [ ] Laptop on power, sleep off (`caffeinate -dis` in a spare Terminal tab), notifications off (Focus on), only the demo tabs open.
- [ ] iPhone: charged > 80%, Focus on but **Messages allowed**, brightness up, auto-lock off, ringer on for haptics/sounds.
- [ ] USB cable plugged in phone ↔ laptop. Get the link-local IP: `ifconfig | grep 169.254` (it changes every time the cable reconnects).
- [ ] Phone hotspot ready as the Wi-Fi backup for the laptop.

## T-45 min: servers

- [ ] **Web server** started by double-clicking `scripts/dev-imessage.command` in **Terminal** (it needs Terminal's Full Disk Access to read replies). Keep the window open.
- [ ] `web/.env.local` has `IMESSAGE_ENABLED=1`, `OPENROUTER_API_KEY`, `DATABASE_URL` (Supabase transaction pooler, port 6543), `HASH_PEPPER`, `STAN_WEBHOOK_SECRET`, `STAN_CREATOR`, `CREATOR_KEY`, the Composio keys/auth configs, `PUBLIC_URL`, `EXPO_URL`. Twilio isn't configured today, so `/api/dev/reply` (Sarah's YES) works as is; if you add Twilio keys, also set `ALLOW_DEV_REPLY=1`. Restart the server after any change (instrumentation and the DB pool only load at startup).
- [ ] **Tunnel:** `cloudflared tunnel --url http://localhost:3000`. Copy the new `https://….trycloudflare.com` URL.
  - [ ] Put it in `PUBLIC_URL` in `web/.env.local` and restart the server (the texted `/get` link and photo links use it).
  - [ ] Update the **Zapier** Webhooks POST URL to `<tunnel>/api/webhooks/stan?key=<STAN_WEBHOOK_SECRET>` and turn the Zap on.
  - [ ] Open `<tunnel>/get` on the phone's Safari to prove it resolves.
- [ ] **Expo:** `REACT_NATIVE_PACKAGER_HOSTNAME=<169.254.x.x> npx expo start --lan` from `app/`. Set `EXPO_URL=exp://<169.254.x.x>:8081` in `web/.env.local` so `/get` opens the app on the demo phone (restart the server if it changed).
- [ ] App loads on the phone in Expo Go (same Expo account on CLI and phone). The demo account is signed in, not the "Dev: sign out" state.

## T-30 min: health checks

- [ ] **iMessage:** `curl -s localhost:3000/api/dev/imessage` → `send` and `replies` both `ok: true`. If replies fail: Full Disk Access for Terminal, quit Terminal (Cmd+Q), double-click the `.command` again.
- [ ] **Round trip:** text `LINK` to the demo Mac's iMessage from the phone → the app link comes back within ~5 s.
- [ ] **DB:** the app's Matches tab loads; `/creator?key=<CREATOR_KEY>` loads. If anything hangs > 15 s, switch the laptop to the hotspot.
- [ ] **LLM:** one opener or interest call works (OpenRouter key valid, has credit). The template fallback covers it if not, but know which one you'll see.
- [ ] **Projector:** `/stage` loads on the dark theme and shows the feed; mirror or extend the display and check it's readable from the back of the room.
- [ ] Audience DNA card: confirm whether it's on `/creator` today. If not, cut it from the close (the script already has the fallback line).

## T-15 min: demo state

- [ ] **No stale Vibe Night:** on `/creator`, **End** any live event from rehearsals.
- [ ] Creator form pre-filled: title **Vibe Night**, Stan HQ box ticked, perk title "20% off my course", perk URL = Maya's real Stan product link.
- [ ] **Stan lead fired early (Zapier polls 1–15 min):** grab Maya's Vibe Pass on Stan with your phone + the demo account's Google email at **T-10 min at the latest**, so the "Reply VIBE" iMessage is already on the phone. Don't reply yet. If it hasn't arrived by T-3 min, run fallback A from `demo-script.md`.
- [ ] **Sarah** is still your connection and there are blurred 2nd-degree cards **via Sarah** on Matches with **no pending intro** on the top one (a leftover `PENDING_BRIDGE`/`INTRO_SENT` from rehearsal means it's already unblurred). If needed, re-run `scripts/dummy.ts` / `scripts/demo-me.ts`.
- [ ] **Liam** is **not** already your connection (otherwise he won't headline as "new" on the radar).
- [ ] Bump tab code field set to `liam`. "Dev: practice bump with liam" is visible (dev build/Expo Go only).
- [ ] Camera permission already granted to Expo Go (do one throwaway snap in rehearsal).
- [ ] Terminal has fallbacks A, B and C from `demo-script.md` pre-typed with real values. Not on the projector.
- [ ] Backup video file is open in a player, paused at 0:00.

## T-5 min

- [ ] Phone on the Events tab, laptop on `/stage`.
- [ ] Run the hook line once in your head. Breathe.

## Right after the event

- [ ] **Rotate the OpenRouter key** (it was pasted in chat). Rotate any other key that was pasted or shown on screen (Composio, Supabase service role, `STAN_WEBHOOK_SECRET`, `CREATOR_KEY`).
- [ ] Turn off the Zapier Zap and stop the Cloudflare tunnel (the trycloudflare URL is public).
- [ ] Stop `next dev` so the Mac stops reading `chat.db`; turn `IMESSAGE_ENABLED` off if you leave it running.
- [ ] Remove Full Disk Access from Terminal if you don't want it permanently.
- [ ] Delete the unused Composio auth configs (LinkedIn, Reddit) created while probing.
- [ ] Back up the Supabase project (real hackers' sign-ups) before cleaning up test users like "Extra Tester".
