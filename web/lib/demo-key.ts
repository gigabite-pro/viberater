// Demo helpers that are open on the Mac (one-phone stand-ins, Find walkers) and locked in the
// cloud: on Vercel they need `x-demo-key: <DEMO_KEY>`, else they answer 404 as if absent.
// The app sends the header from EXPO_PUBLIC_DEMO_KEY (app/.env.local, gitignored).
import { createHash, timingSafeEqual } from "node:crypto";
import { HttpError } from "./http";

const digest = (s: string) => createHash("sha256").update(s).digest();

export function requireDemoKey(req: Request): void {
  if (!process.env.VERCEL) return;
  const want = process.env.DEMO_KEY ?? "";
  const got = req.headers.get("x-demo-key") ?? "";
  if (want.length < 16 || !got || !timingSafeEqual(digest(want), digest(got))) throw new HttpError(404, "not_found");
}
