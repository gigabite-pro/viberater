// GET /api/edge-photo/<a>/<b>?v=&s= — a bump photo, only with a valid signature (lib/photos).
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { handler, HttpError } from "@/lib/http";
import { edgePhotoSig } from "@/lib/photos";
import { r2Configured, r2SignedGet } from "@/lib/r2";

const UUID = /^[0-9a-f-]{36}$/i;

export const GET = handler(async (req: Request, ctx: { params: Promise<{ a: string; b: string }> }) => {
  const { a, b } = await ctx.params;
  const url = new URL(req.url);
  const v = Number(url.searchParams.get("v"));
  const s = url.searchParams.get("s") ?? "";
  if (!UUID.test(a) || !UUID.test(b) || !Number.isInteger(v) || v <= 0) throw new HttpError(404, "not_found");
  const want = Buffer.from(edgePhotoSig(a, b, v));
  const got = Buffer.from(s);
  if (got.length !== want.length || !timingSafeEqual(got, want)) throw new HttpError(403, "bad_signature");
  const [meta] = await sql<{ photo_key: string | null }[]>`
    select photo_key from edges where least(a, b) = least(${a}::uuid, ${b}::uuid)
       and greatest(a, b) = greatest(${a}::uuid, ${b}::uuid) and photo_v = ${v}`;
  if (meta?.photo_key && r2Configured()) {
    // In R2: hand out a short-lived presigned link (the signature was checked above).
    return NextResponse.redirect(await r2SignedGet(meta.photo_key), {
      status: 302,
      headers: { "cache-control": "private, max-age=300" },
    });
  }
  const [row] = await sql<{ photo_jpeg: Buffer | null }[]>`
    select photo_jpeg from edges where least(a, b) = least(${a}::uuid, ${b}::uuid)
       and greatest(a, b) = greatest(${a}::uuid, ${b}::uuid) and photo_v = ${v}`;
  if (!row?.photo_jpeg) throw new HttpError(404, "not_found");
  return new NextResponse(new Uint8Array(row.photo_jpeg), {
    headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=31536000, immutable" },
  });
});
