// GET /api/dev/imessage — demo-prep health check: can this Mac send iMessages and read
// replies? Sends nothing and reads no message content. Local only (never on Vercel).
import { NextResponse } from "next/server";
import { handler, HttpError } from "@/lib/http";
import { imessageStatus } from "@/lib/imessage";

export const GET = handler(async () => {
  if (process.env.VERCEL) throw new HttpError(404, "not_found");
  return NextResponse.json(await imessageStatus(), { headers: { "cache-control": "no-store" } });
});
