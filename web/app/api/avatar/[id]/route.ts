// GET /api/avatar/<id>?v=&s= — a profile photo, only with a valid signature (see lib/avatar).
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { avatarSig } from "@/lib/avatar";
import { sql } from "@/lib/db";
import { handler, HttpError } from "@/lib/http";
import { r2Configured, r2SignedGet } from "@/lib/r2";

const UUID = /^[0-9a-f-]{36}$/i;

export const GET = handler(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const v = Number(url.searchParams.get("v"));
  const s = url.searchParams.get("s") ?? "";
  if (!UUID.test(id) || !Number.isInteger(v) || v <= 0) throw new HttpError(404, "not_found");
  const want = Buffer.from(avatarSig(id, v));
  const got = Buffer.from(s);
  if (got.length !== want.length || !timingSafeEqual(got, want)) throw new HttpError(403, "bad_signature");

  const [meta] = await sql<{ avatar_key: string | null }[]>`
    select avatar_key from users where id = ${id} and avatar_v = ${v}`;
  if (meta?.avatar_key && r2Configured()) {
    // In R2: hand out a short-lived presigned link (access was checked above).
    return NextResponse.redirect(await r2SignedGet(meta.avatar_key), {
      status: 302,
      headers: { "cache-control": "private, max-age=300" },
    });
  }
  const [row] = await sql<{ avatar_jpeg: Buffer | null }[]>`
    select avatar_jpeg from users where id = ${id} and avatar_v = ${v}`;
  if (!row?.avatar_jpeg) throw new HttpError(404, "not_found");
  return new NextResponse(new Uint8Array(row.avatar_jpeg), {
    headers: {
      "content-type": "image/jpeg",
      // The URL changes with every new photo, so it can be cached forever.
      "cache-control": "private, max-age=31536000, immutable",
    },
  });
});
