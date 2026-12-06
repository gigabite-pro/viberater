// POST /api/sync/fetch { provider } — pulls top artists + top songs (Spotify) or
// subscriptions (YouTube) through Composio, STORES real results in synced_items
// (replacing that provider's previous rows), and returns them to the phone.
// The payload is never logged; errors carry codes, never bodies.
import { NextResponse } from "next/server";
import { z } from "zod";
import type { SyncFetchResponse } from "@viberater/shared";
import { requireUser } from "@/lib/auth";
import {
  composioConfigured, connectionStatus, fetchSpotifyTaste, fetchYoutubeSubscriptions,
  FIXTURE_ARTISTS, FIXTURE_CHANNELS, FIXTURE_TRACKS,
} from "@/lib/composio";
import { handler, HttpError, parseBody } from "@/lib/http";
import { storeSynced } from "@/lib/synced";

const Body = z.object({ provider: z.enum(["spotify", "youtube"]) });

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  const { provider } = await parseBody(req, Body);
  const placeholder = !composioConfigured(provider);
  if (!placeholder && !(await connectionStatus(me.id))[provider]) throw new HttpError(409, "not_connected");

  let res: SyncFetchResponse;
  if (provider === "spotify") {
    // Top artists over 4 weeks / 6 months / all time + followed + recently played (when the
    // connection has those scopes) + top songs. Only fails if no artist list was readable.
    res = placeholder
      ? { provider, placeholder, artists: FIXTURE_ARTISTS, tracks: FIXTURE_TRACKS }
      : { provider, placeholder, ...(await fetchSpotifyTaste(me.id)) };
  } else {
    // Subscriptions, paged (up to 100); shared-quota fallback to Composio's logs.
    res = placeholder
      ? { provider, placeholder, channels: FIXTURE_CHANNELS }
      : { provider, placeholder, ...(await fetchYoutubeSubscriptions(me.id)) };
  }

  // Fixtures aren't anyone's data: only real syncs are stored.
  if (!placeholder) await storeSynced(me.id, provider, res);

  return NextResponse.json(res, { headers: { "cache-control": "no-store" } });
});
