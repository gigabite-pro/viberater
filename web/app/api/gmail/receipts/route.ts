// GET /api/gmail/receipts — "vibe receipts": counts of mail from a fixed allowlist of
// senders (Strava, Resident Advisor, Beli, …) mapped to interests by a fixed table.
// Pass-through: only sender labels + counts are returned, nothing is stored or logged.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { composioConfigured, fetchVibeReceipts, FIXTURE_RECEIPTS, googleConnected } from "@/lib/composio";
import { handler } from "@/lib/http";
import { receiptPicks } from "@/lib/receipts";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  if (!composioConfigured("gmail")) {
    return NextResponse.json({ connected: true, placeholder: true, sources: FIXTURE_RECEIPTS, picks: receiptPicks(FIXTURE_RECEIPTS) });
  }
  if (!(await googleConnected(me.id, "gmail"))) {
    return NextResponse.json({ connected: false, placeholder: false, sources: [], picks: [] });
  }
  const sources = await fetchVibeReceipts(me.id);
  return NextResponse.json(
    { connected: true, placeholder: false, sources, picks: receiptPicks(sources) },
    { headers: { "cache-control": "no-store" } },
  );
});
