// Photo links for the projector. Photos in R2 get a presigned R2 URL straight away, so the
// browser loads each picture from R2 without another server hop and database lookup per image
// (on Vercel those extra lookups piled up behind the pooler and stalled the whole page).
// Signed URLs are reused per instance for 5h (valid 6h), so polling doesn't churn them.
import { edgePhotoUrl } from "@/lib/photos";
import { r2Configured, r2SignedGet } from "@/lib/r2";

const cache = new Map<string, { url: string; until: number }>();

export async function stagePhotoUrl(a: string, b: string, v: number, key: string | null): Promise<string | null> {
  if (!v) return null;
  if (!key || !r2Configured()) return edgePhotoUrl(a, b, v);
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.url;
  const url = await r2SignedGet(key, 6 * 3600);
  cache.set(key, { url, until: Date.now() + 5 * 3600_000 });
  return url;
}
