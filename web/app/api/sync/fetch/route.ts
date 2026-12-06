// POST /api/sync/fetch { provider } — pulls top artists + top songs (Spotify) or
// subscriptions (YouTube) through Composio, STORES real results in synced_items
// (replacing that provider's previous rows), and returns them to the phone.
// The payload is never logged; errors carry codes, never bodies.
import { NextResponse } from "next/server";
import { z } from "zod";
import type { SyncFetchResponse, SyncedTrack } from "@viberater/shared";
import { requireUser } from "@/lib/auth";
import {
  composioConfigured, connectionStatus, fetchSpotifyArtists, fetchSpotifyTracks, fetchYoutubeChannels,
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
    if (placeholder) {
      res = { provider, placeholder, artists: FIXTURE_ARTISTS, tracks: FIXTURE_TRACKS };
    } else {
      // Songs are a bonus: if Composio's top-tracks tool fails, artists still sync.
      const [artists, tracks] = await Promise.all([
        fetchSpotifyArtists(me.id),
        fetchSpotifyTracks(me.id).catch((): SyncedTrack[] => []),
      ]);
      res = { provider, placeholder, artists, tracks };
    }
  } else {
    res = { provider, placeholder, channels: placeholder ? FIXTURE_CHANNELS : await fetchYoutubeChannels(me.id) };
  }

  // Fixtures aren't anyone's data: only real syncs are stored.
  if (!placeholder) await storeSynced(me.id, provider, res);

  return NextResponse.json(res, { headers: { "cache-control": "no-store" } });
});
