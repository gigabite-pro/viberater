// POST /api/me/avatar { jpeg, tiny } — set my profile photo (base64 JPEGs, resized on the phone).
// DELETE /api/me/avatar — remove it.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { avatarUrl } from "@/lib/avatar";
import { sql } from "@/lib/db";
import { handler, HttpError, parseBody } from "@/lib/http";
import { r2Configured, r2Delete, r2Put } from "@/lib/r2";
import { randomBytes } from "node:crypto";

const Body = z.object({
  jpeg: z.string().min(100).max(700_000), // ~512px JPEG, base64
  tiny: z.string().min(20).max(4_000), // ~8px JPEG, base64
});

function jpegBytes(b64: string): Buffer {
  const buf = Buffer.from(b64, "base64");
  // JPEG magic number: the server never stores anything that isn't a JPEG.
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) throw new HttpError(400, "not_jpeg");
  return buf;
}

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  const body = await parseBody(req, Body);
  const jpeg = jpegBytes(body.jpeg);
  jpegBytes(body.tiny);
  const [prev] = await sql<{ avatar_key: string | null }[]>`select avatar_key from users where id = ${me.id}`;
  // R2 when configured (Postgres keeps only the key), else the bytes stay in Postgres.
  const key = r2Configured() ? `avatars/${me.id}/${randomBytes(8).toString("hex")}.jpg` : null;
  if (key) await r2Put(key, jpeg);
  const [row] = await sql<{ avatar_v: number }[]>`
    update users set avatar_jpeg = ${key ? null : jpeg}, avatar_key = ${key},
           avatar_tiny = ${"data:image/jpeg;base64," + body.tiny},
           avatar_v = avatar_v + 1, updated_at = now()
     where id = ${me.id}
     returning avatar_v`;
  if (prev?.avatar_key && prev.avatar_key !== key) void r2Delete(prev.avatar_key).catch(() => {});
  return NextResponse.json({ ok: true, avatarUrl: avatarUrl(me.id, row.avatar_v) });
});

export const DELETE = handler(async (req: Request) => {
  const me = await requireUser(req);
  const [prev] = await sql<{ avatar_key: string | null }[]>`select avatar_key from users where id = ${me.id}`;
  await sql`update users set avatar_jpeg = null, avatar_key = null, avatar_tiny = null, avatar_v = avatar_v + 1, updated_at = now() where id = ${me.id}`;
  if (prev?.avatar_key && r2Configured()) void r2Delete(prev.avatar_key).catch(() => {});
  return NextResponse.json({ ok: true, avatarUrl: null });
});
