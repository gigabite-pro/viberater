// POST /api/sync/connect { provider, callbackUrl? } — returns a Composio hosted
// Connect Link for the phone to open in the system browser. The Composio key never
// leaves the server.
import { NextResponse } from "next/server";
import { z } from "zod";
import type { SyncConnectResponse } from "@viberater/shared";
import { requireUser } from "@/lib/auth";
import { composioConfigured, connectionStatus, createConnectLink, dropConnections } from "@/lib/composio";
import { handler, parseBody } from "@/lib/http";

const Body = z.object({
  provider: z.enum(["spotify", "youtube"]),
  /** The app's deep link (exp://… in Expo Go, viberater://… in a dev build). */
  callbackUrl: z.string().max(500).optional(),
  /** Drop the existing connection first (revoked token, or to grant newly added scopes). */
  reconnect: z.boolean().optional(),
});

/** Composio isn't documented to accept custom schemes, so bounce through our own https route. */
function bounceUrl(req: Request, appUrl: string | undefined): string | undefined {
  if (!appUrl) return undefined;
  const base = process.env.PUBLIC_BASE_URL?.replace(/\/$/, "") || new URL(req.url).origin;
  return `${base}/api/sync/callback?to=${encodeURIComponent(appUrl)}`;
}

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  const { provider, callbackUrl, reconnect } = await parseBody(req, Body);

  if (!composioConfigured(provider)) {
    const res: SyncConnectResponse = { provider, placeholder: true, redirectUrl: null, alreadyConnected: true };
    return NextResponse.json(res);
  }
  if (reconnect) await dropConnections(me.id, provider);
  // Composio's link() refuses a second ACTIVE account on one auth config: check first.
  else if ((await connectionStatus(me.id))[provider]) {
    const res: SyncConnectResponse = { provider, placeholder: false, redirectUrl: null, alreadyConnected: true };
    return NextResponse.json(res);
  }
  const redirectUrl = await createConnectLink(me.id, provider, bounceUrl(req, callbackUrl));
  const res: SyncConnectResponse = { provider, placeholder: false, redirectUrl, alreadyConnected: false };
  return NextResponse.json(res);
});
