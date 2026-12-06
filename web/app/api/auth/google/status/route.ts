// GET /api/auth/google/status — which Google products are connected for this user.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { composioConfigured, googleDetail } from "@/lib/composio";
import { handler } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  const [calendar, gmail] = await Promise.all([googleDetail(me.id, "google"), googleDetail(me.id, "gmail")]);
  return NextResponse.json(
    {
      placeholder: !composioConfigured("google"),
      connected: { calendar: calendar.state === "active", gmail: gmail.state === "active" },
      detail: { calendar, gmail },
    },
    { headers: { "cache-control": "no-store" } },
  );
});
