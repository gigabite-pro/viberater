// POST /api/auth/start — step 0 of Google-first signup. Creates a provisional user and
// hands the device its secret, so the Composio Google connection has a stable user id.
// The account is finished by /api/auth/google/complete (identity) and PATCH /api/me (phone).
import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { newDeviceSecret } from "@/lib/auth";
import { sql } from "@/lib/db";
import { handler } from "@/lib/http";

export const POST = handler(async () => {
  const { secret, hash } = newDeviceSecret();
  const username = `viber${randomBytes(3).toString("hex")}`;
  const [user] = await sql<{ id: string }[]>`
    insert into users (username, name, device_secret_hash, onboarded)
    values (${username}, '', ${hash}, false)
    returning id`;
  return NextResponse.json({ userId: user.id, username, secret });
});
