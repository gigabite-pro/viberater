// GET /api/stanley/oauth/client — Vibe-Rater's OAuth Client ID Metadata Document for Stanley's
// MCP server (this URL is our client_id). Public, contains no data. See lib/stanley-oauth.ts.
import { NextResponse } from "next/server";
import { clientMetadata } from "@/lib/stanley-oauth";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(clientMetadata(), { headers: { "cache-control": "public, max-age=300" } });
}
