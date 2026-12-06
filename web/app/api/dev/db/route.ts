// GET /api/dev/db — which database host this dev server is using right now, and a timed
// ping. Host name only (never credentials). Never on Vercel.
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { handler, HttpError } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handler(async () => {
  if (process.env.VERCEL) throw new HttpError(404, "not_found");
  let host = "unknown";
  try {
    host = new URL(process.env.DATABASE_URL ?? "").host;
  } catch {}
  const t = Date.now();
  await sql`select 1`;
  return NextResponse.json({ host, pingMs: Date.now() - t }, { headers: { "cache-control": "no-store" } });
});
