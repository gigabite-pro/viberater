// Cloudflare R2 (S3-compatible) for images: bump photos and profile photos. The bucket is
// private; our own signed routes (/api/avatar, /api/edge-photo) check access and then
// redirect to a short-lived presigned R2 URL. Without the R2_* env vars, images stay in
// Postgres (bytea) exactly as before.
import { AwsClient } from "aws4fetch";

const ACCOUNT = process.env.R2_ACCOUNT_ID;
const BUCKET = process.env.R2_BUCKET;
const KEY_ID = process.env.R2_ACCESS_KEY_ID;
const SECRET = process.env.R2_SECRET_ACCESS_KEY;

export function r2Configured(): boolean {
  return Boolean(ACCOUNT && BUCKET && KEY_ID && SECRET);
}

let client: AwsClient | null = null;
function r2(): AwsClient {
  if (!r2Configured()) throw new Error("r2_not_configured");
  return (client ??= new AwsClient({ accessKeyId: KEY_ID!, secretAccessKey: SECRET!, service: "s3", region: "auto" }));
}

const objectUrl = (key: string) =>
  `https://${ACCOUNT}.r2.cloudflarestorage.com/${BUCKET}/${key.split("/").map(encodeURIComponent).join("/")}`;

export async function r2Put(key: string, body: Uint8Array, contentType = "image/jpeg"): Promise<void> {
  // Raw bytes with an explicit length: inside Next's patched fetch a Blob/stream body goes
  // out chunked, and R2 rejects that with 411 Length Required.
  const bytes = body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer;
  const res = await r2().fetch(objectUrl(key), {
    method: "PUT",
    body: bytes,
    headers: {
      "content-type": contentType,
      "content-length": String(body.byteLength),
      "cache-control": "private, max-age=31536000, immutable",
    },
  });
  if (!res.ok) throw new Error(`r2_put_${res.status}`);
}

export async function r2Delete(key: string): Promise<void> {
  const res = await r2().fetch(objectUrl(key), { method: "DELETE" });
  if (!res.ok && res.status !== 404) throw new Error(`r2_delete_${res.status}`);
}

/** A presigned GET URL, valid for `seconds` (default 10 minutes). */
export async function r2SignedGet(key: string, seconds = 600): Promise<string> {
  const url = new URL(objectUrl(key));
  url.searchParams.set("X-Amz-Expires", String(seconds));
  const signed = await r2().sign(new Request(url, { method: "GET" }), { aws: { signQuery: true } });
  return signed.url;
}

/** Fetches an object's bytes (used by the bytea -> R2 move and as a proxy fallback). */
export async function r2Get(key: string): Promise<Uint8Array | null> {
  const res = await r2().fetch(objectUrl(key));
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`r2_get_${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}
