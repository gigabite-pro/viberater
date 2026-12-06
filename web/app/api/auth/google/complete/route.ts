// POST /api/auth/google/complete — after the Composio consent: read the Google identity,
// then either finish this (provisional) account or sign the device back into the
// account that already owns this Google email. Only a peppered hash of the email is stored.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { composioConfigured, getGoogleIdentity, googleConnected } from "@/lib/composio";
import { sql } from "@/lib/db";
import { handler, HttpError } from "@/lib/http";
import { emailHash } from "@/lib/pepper";
import { upgradeUsername } from "@/lib/username";

interface Row {
  id: string;
  username: string;
  name: string;
  onboarded: boolean;
  has_profile: boolean;
}

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  if (!composioConfigured("google")) throw new HttpError(400, "google_not_configured");
  if (!(await googleConnected(me.id))) {
    return NextResponse.json({ status: "pending" });
  }

  const identity = await getGoogleIdentity(me.id);
  const hash = emailHash(identity.email);

  const [owner] = await sql<Row[]>`
    select id, username, name, onboarded, (vibe is not null) as has_profile
      from users where email_hash = ${hash} and id <> ${me.id}`;

  if (owner) {
    // Signing back in: hand this device's secret to the existing account and drop the
    // provisional one (only if it's still an empty shell).
    await sql.begin(async (tx) => {
      const [{ device_secret_hash }] = await tx<{ device_secret_hash: string }[]>`
        select device_secret_hash from users where id = ${me.id}`;
      await tx`update users set device_secret_hash = null where id = ${me.id}`;
      await tx`update users set device_secret_hash = ${device_secret_hash}, google_connected = true, updated_at = now() where id = ${owner.id}`;
      await tx`delete from users where id = ${me.id} and not onboarded and phone is null
                 and not exists (select 1 from edges where a = ${me.id} or b = ${me.id})`;
    });
    return NextResponse.json({
      status: "ok",
      userId: owner.id,
      username: owner.username,
      name: owner.name,
      avatarUrl: null,
      existing: true,
      onboarded: owner.onboarded,
      hasProfile: owner.has_profile,
    });
  }

  const [row] = await sql<Row[]>`
    update users set
      email_hash = ${hash},
      name = case when name = '' then ${identity.name ?? ""} else name end,
      google_connected = true,
      updated_at = now()
    where id = ${me.id}
    returning id, username, name, onboarded, (vibe is not null) as has_profile`;
  row.username = await upgradeUsername(row.id, row.username, row.name);
  return NextResponse.json({
    status: "ok",
    userId: row.id,
    username: row.username,
    name: row.name,
    avatarUrl: null,
    existing: false,
    onboarded: row.onboarded,
    hasProfile: row.has_profile,
  });
});
