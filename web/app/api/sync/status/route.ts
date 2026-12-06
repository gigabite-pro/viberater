// GET /api/sync/status — which providers this user has connected through Composio, plus
// each connection's state (active / pending / failed: denied / expired / none) so the app
// can stop polling early and say what happened.
import { NextResponse } from "next/server";
import { SYNC_PROVIDERS, type SyncStatusResponse } from "@viberater/shared";
import { requireUser } from "@/lib/auth";
import { composioConfigured, connectionDetails } from "@/lib/composio";
import { handler } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  // Unconfigured providers report connected (placeholder): fetch then serves fixtures.
  const detail = await connectionDetails(me.id);
  const res: SyncStatusResponse = {
    placeholder: !SYNC_PROVIDERS.some(composioConfigured),
    connected: { spotify: detail.spotify.state === "active", youtube: detail.youtube.state === "active" },
    detail,
  };
  return NextResponse.json(res, { headers: { "cache-control": "no-store" } });
});
