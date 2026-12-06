// POST /api/dev/demo-login { username } — signs the second stage phone in as the demo partner
// (Liam by default, DEMO_PARTNER) without Google. Always needs `x-demo-key` (on the Mac too),
// and only works for that one seed account. Issues a fresh device secret, which signs out any
// other phone that was Liam.
import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { newDeviceSecret } from "@/lib/auth";
import { sql } from "@/lib/db";
import { DEMO_PARTNER } from "@/lib/demo-ready";
import { handler, HttpError, parseBody } from "@/lib/http";

const Body = z.object({ username: z.string().trim().toLowerCase().min(1).max(40).default(DEMO_PARTNER) });
const digest = (s: string) => createHash("sha256").update(s).digest();

export const POST = handler(async (req: Request) => {
  const want = process.env.DEMO_KEY ?? "";
  const got = req.headers.get("x-demo-key") ?? "";
  if (want.length < 16 || !got || !timingSafeEqual(digest(want), digest(got))) throw new HttpError(404, "not_found");
  const body = await parseBody(req, Body);
  if (body.username !== DEMO_PARTNER) throw new HttpError(403, "not_a_demo_account");
  const { secret, hash } = newDeviceSecret();
  const [row] = await sql<{ id: string; username: string; name: string; has_profile: boolean }[]>`
    update users set device_secret_hash = ${hash}, onboarded = true, updated_at = now()
     where username = ${body.username}
     returning id, username, name, (vibe is not null) as has_profile`;
  if (!row) throw new HttpError(404, "no_such_user");
  return NextResponse.json(
    { userId: row.id, username: row.username, name: row.name, secret, hasProfile: row.has_profile },
    { headers: { "cache-control": "no-store" } },
  );
});
