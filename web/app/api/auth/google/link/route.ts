// POST /api/auth/google/link { callbackUrl, product? } — Composio-hosted Google consent,
// managed OAuth. product "calendar" (default: identity + people you've met) or "gmail"
// (optional: people you email + vibe receipts, metadata only). Placeholder mode (no
// key/auth config) tells the app to fall back to the manual name + phone form.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { composioConfigured, createConnectLink, googleConnected } from "@/lib/composio";
import { handler, parseBody } from "@/lib/http";

const Body = z.object({
  callbackUrl: z.string().max(500).optional(),
  product: z.enum(["calendar", "gmail"]).default("calendar"),
});

/** Composio isn't documented to accept custom schemes, so bounce through our own route. */
function bounceUrl(req: Request, appUrl: string | undefined): string | undefined {
  if (!appUrl) return undefined;
  const base = process.env.PUBLIC_BASE_URL?.replace(/\/$/, "") || new URL(req.url).origin;
  return `${base}/api/sync/callback?to=${encodeURIComponent(appUrl)}`;
}

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  const { callbackUrl, product } = await parseBody(req, Body);
  const toolkit = product === "gmail" ? "gmail" : "google";
  if (!composioConfigured(toolkit)) {
    return NextResponse.json({ placeholder: true, redirectUrl: null, alreadyConnected: false });
  }
  if (await googleConnected(me.id, toolkit)) {
    return NextResponse.json({ placeholder: false, redirectUrl: null, alreadyConnected: true });
  }
  const redirectUrl = await createConnectLink(me.id, toolkit, bounceUrl(req, callbackUrl));
  return NextResponse.json({ placeholder: false, redirectUrl, alreadyConnected: false });
});
