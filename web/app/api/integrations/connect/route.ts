// POST /api/integrations/connect { source: "strava", callbackUrl? } — Composio hosted
// Connect Link for the phone's system browser. Bounces back through /api/sync/callback.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { handler, parseBody } from "@/lib/http";
import { bounceUrl, extraConfigured, extraConnected, extraConnectLink } from "@/lib/integrations/composio-extra";
import { OAUTH_SOURCES } from "@/lib/integrations/types";

const Body = z.object({
  source: z.enum(OAUTH_SOURCES),
  /** The app's deep link (exp://… in Expo Go, viberater://… in a dev build). */
  callbackUrl: z.string().max(500).optional(),
});

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  const { source, callbackUrl } = await parseBody(req, Body);
  if (!extraConfigured(source)) {
    return NextResponse.json({ source, placeholder: true, redirectUrl: null, alreadyConnected: true });
  }
  // Composio refuses a second ACTIVE account on one auth config: check first.
  if (await extraConnected(me.id, source)) {
    return NextResponse.json({ source, placeholder: false, redirectUrl: null, alreadyConnected: true });
  }
  const redirectUrl = await extraConnectLink(me.id, source, bounceUrl(req, callbackUrl));
  return NextResponse.json({ source, placeholder: false, redirectUrl, alreadyConnected: false });
});
