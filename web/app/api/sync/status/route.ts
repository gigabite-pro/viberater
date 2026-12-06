// GET /api/sync/status — which providers this user has connected through Composio.
import { NextResponse } from "next/server";
import { SYNC_PROVIDERS, type SyncStatusResponse } from "@viberater/shared";
import { requireUser } from "@/lib/auth";
import { composioConfigured, connectionStatus } from "@/lib/composio";
import { handler } from "@/lib/http";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  // Unconfigured providers report connected (placeholder): fetch then serves fixtures.
  const res: SyncStatusResponse = {
    placeholder: !SYNC_PROVIDERS.some(composioConfigured),
    connected: await connectionStatus(me.id),
  };
  return NextResponse.json(res, { headers: { "cache-control": "no-store" } });
});
