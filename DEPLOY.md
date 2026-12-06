# Deploying the web server to Vercel (iMessage through the Mac relay)

**Live:** https://viberater-three.vercel.app (project `viberater`, deployed Dec 5 2026). Redeploy from the repo root:
`npx vercel@56.2.1 deploy --prod` (the globally installed CLI 41 is too old for Vercel's deploy API). `.vercelignore`
uploads only `web/`, `shared/` and the root package files, never `.env*`.

The cloud server can't drive Messages.app, so texts go through an **outbox** that a small
**relay agent on the Mac** drains (CONTEXT.md §29). The Mac only makes outbound HTTPS calls, so
it works behind any Wi-Fi/NAT with no tunnel. The demo setup (server on the Mac, direct
iMessage, local Postgres) is untouched: relay mode is only on where `SMS_TRANSPORT=relay` is set.

## 1. Database (Supabase)

- The app uses the **transaction pooler** URL (port 6543); `web/lib/db.ts` already sets
  `prepare: false` and 1 connection per instance on Vercel.
- Migrations and copies go through the **session pooler**: the same URL on port 5432.
- The cloud DB is behind the local demo DB. Bring it up to date (step 2 REPLACES the cloud rows):
  1. `DATABASE_URL=<cloud session-pooler URL> npx tsx scripts/migrate.mts` (applies 0014–0019, incl. `0018_outbox.sql`)
  2. `npx tsx scripts/db-copy.mts local-to-cloud` (copies the demo data up; rebuilds `entity_hash_counts`)
- `HASH_PEPPER` on Vercel must be the one the cloud data was hashed with, or no hashes match.

## 2. Vercel project

- Import from GitHub, or from the CLI at the **repo root** (`npx vercel link`), with
  **Root Directory = `web`**. Keep "Include files outside the root directory" on: `web` imports
  `shared/` through npm workspaces. Framework: Next.js (auto). No `vercel.json` is needed.
- Region: pick the one closest to Supabase `ca-central-1` (Montreal); Vercel's default `iad1` (Washington) is a short hop.
- **Deployment Protection:** preview URLs sit behind Vercel's login wall, which also blocks the
  relay agent, the Stan/Zapier webhook and the app. Point the relay at the **production** domain
  (`<project>.vercel.app`, not protected by default), or turn protection off for previews.

### Environment variables (Production)

| Variable | Value |
|---|---|
| `DATABASE_URL` | Supabase **transaction pooler** URL (port 6543) — `CLOUD_DATABASE_URL` in `web/.env.local` |
| `HASH_PEPPER` | same as `web/.env.local` |
| `SMS_TRANSPORT` | `relay` |
| `RELAY_TOKEN` | new random secret: `openssl rand -hex 32` (same value goes in the Mac's relay.env) |
| `IMESSAGE_ENABLED` | `0` (or leave unset; it's also ignored off macOS) |
| `PUBLIC_URL` | `https://<project>.vercel.app` (links inside texts, /get, creator page) |
| `PUBLIC_BASE_URL` | same, only if Twilio is used (webhook signature URL) |
| `EXPO_URL` | the `exp://…` link /get opens (a tunnel URL; the cable IP won't work for others) |
| `STAN_WEBHOOK_SECRET`, `STAN_CREATOR`, `CREATOR_KEY` | from `web/.env.local` |
| `OPENROUTER_API_KEY` (or `ANTHROPIC_API_KEY`) | from `web/.env.local` |
| `COMPOSIO_API_KEY`, `COMPOSIO_*_AUTH_CONFIG_ID` | from `web/.env.local` |
| `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | from `web/.env.local` (photos) |
| optional | `TWILIO_*` (SMS fallback for non-iMessage numbers), `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (Realtime), `RELAY_MAX_ATTEMPTS` (5), `RELAY_MAX_AGE_MIN` (360), `STANLEY_KEY_VERSION` |
| **never in the cloud** | `ALLOW_DEV_REPLY` (it would let anyone fake a "YES"), `RELAY_ENQUEUE_FAKE` (tests only), `CLOUD_DATABASE_URL` |

No cron is needed: expired leases and retries are handled whenever the relay pulls.

## 3. The Mac relay

1. Run `scripts/imessage-relay.command` once (double-click or Terminal). It creates
   `~/.viberater-relay/relay.env` (outside the repo, mode 600). Fill in:
   ```
   RELAY_SERVER_URL=https://<project>.vercel.app
   RELAY_TOKEN=<the same RELAY_TOKEN as on Vercel>
   ```
2. Run it again and keep the Terminal window open. It needs Full Disk Access for Terminal
   (replies from chat.db) and the "control Messages" Automation prompt on the first send — the
   same one-time setup as the demo. It keeps the Mac awake (`caffeinate`) and restarts on a crash.
3. Check: `curl -H "Authorization: Bearer $RELAY_TOKEN" https://<project>.vercel.app/api/relay/health`
   → `ok: true`, your relay's `lastSeenSecAgo` under 30, queue depth.
4. Dry run first if you like: add `RELAY_DRY_RUN=1` to relay.env (prints instead of sending).

**Don't run the relay against a server on the same Mac that has `IMESSAGE_ENABLED=1` in direct
mode** — that server reads chat.db itself. In relay mode the server never starts its own watcher.

## 4. Switching over (done Sun Dec 6 2026: see CONTEXT.md §30, incl. how to fall back to the Mac)

- App: `EXPO_PUBLIC_API_URL` / `EXPO_PUBLIC_FALLBACK_API_URL` → the Vercel URL.
- Zapier: the Stan webhook URL → `https://<project>.vercel.app/api/webhooks/stan?key=…`.
- Composio needs no dashboard change: callback URLs are built per request from `PUBLIC_BASE_URL`
  or the request origin (`/api/sync/callback`).
- Twilio (if used): inbound webhook → `/api/twilio/inbound`.

## 5. What's different on Vercel (several instances, no shared memory)

| In-memory thing | Effect on Vercel | Matters? |
|---|---|---|
| Stan teaser label map (`lib/teaser.ts`, the lead's typed answer kept a day for wording) | `/get` on another instance falls back to generic wording | **Yes**, a bit: the "into Fred again.." line can vanish. Fix: store the label (not raw text) in a table |
| 2nd-degree cache (`lib/matches.ts`, 10 s, dropped on bump/connect) | another instance can show a graph up to 10 s stale after a bump | Minor (the app polls; it catches up) |
| Stanley API rate limit (60/min/creator) | per instance, so effectively looser | Minor |
| Caches: Audience DNA, Stanley ideas (10 min), demo items, vibe-user count (30 s) | each instance warms its own → a few more LLM calls | No |
| Dev walker / stand-ins / `/api/dev/*` (`find.ts`) | already disabled when `VERCEL` is set | No |
| DB watchdog (`lib/db.ts`) | already off on Vercel | No |
| iMessage echo guard | lives in the relay agent now | No |

Other notes: `instrumentation-node.ts` only starts the chat.db watcher when `IMESSAGE_ENABLED=1`
on macOS **and** `SMS_TRANSPORT` is direct, so it never runs on Vercel. `createEvent` texting every
fan inline is now just inserts into the outbox (fast), and the relay paces the actual sends.
