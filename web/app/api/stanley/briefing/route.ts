// GET /api/stanley/briefing — the ready-to-paste audience briefing for Stanley's Brain (or any chat).
// Auth: Authorization: Bearer vrk_…, or ?t=<expiring read-only briefing token> for assistants that
// can only open a link. ?download=1 serves it as a Markdown file to upload.
import { handler, HttpError } from "@/lib/http";
import { creatorForBriefingToken, rateLimited, requireStanleyCreator, stanleyBriefing } from "@/lib/stanley";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const url = new URL(req.url);
  const token = url.searchParams.get("t");
  let creatorId: string;
  if (token) {
    const id = creatorForBriefingToken(token);
    if (!id) throw new HttpError(401, "bad_or_expired_link");
    if (rateLimited(id)) throw new HttpError(429, "slow_down");
    creatorId = id;
  } else {
    creatorId = await requireStanleyCreator(req);
  }
  const text = await stanleyBriefing(creatorId);
  if (!text) throw new HttpError(404, "creator_not_found");
  const headers: Record<string, string> = {
    "content-type": url.searchParams.get("download") === "1" ? "text/markdown; charset=utf-8" : "text/plain; charset=utf-8",
    "cache-control": "no-store",
    "x-robots-tag": "noindex",
  };
  if (url.searchParams.get("download") === "1") headers["content-disposition"] = 'attachment; filename="vibe-rater-audience.md"';
  return new Response(text, { headers });
});
