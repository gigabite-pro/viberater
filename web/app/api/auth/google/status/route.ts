// GET /api/auth/google/status — which Google products are connected for this user.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { composioConfigured, googleConnected } from "@/lib/composio";
import { handler } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  const [calendar, gmail] = await Promise.all([googleConnected(me.id, "google"), googleConnected(me.id, "gmail")]);
  return NextResponse.json({
    placeholder: !composioConfigured("google"),
    connected: { calendar, gmail },
  });
});
