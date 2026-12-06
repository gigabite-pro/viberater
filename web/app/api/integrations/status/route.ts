// GET /api/integrations/status — which OAuth extra sources (Strava) are connected.
// Username/API-key sources (Letterboxd, Duolingo, Hevy) have no server-side connection.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handler } from "@/lib/http";
import { extraConfigured, extraConnected } from "@/lib/integrations/composio-extra";
import { OAUTH_SOURCES, type OAuthSource } from "@/lib/integrations/types";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  const sources = {} as Record<OAuthSource, { placeholder: boolean; connected: boolean }>;
  for (const s of OAUTH_SOURCES) {
    sources[s] = { placeholder: !extraConfigured(s), connected: await extraConnected(me.id, s) };
  }
  return NextResponse.json({ sources }, { headers: { "cache-control": "no-store" } });
});
