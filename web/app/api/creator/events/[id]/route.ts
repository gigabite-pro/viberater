// GET  /api/creator/events/<id> — who's behind the numbers: here, going, 20% claims, photos.
// POST /api/creator/events/<id> { action: "pods" | "endpods" | "crowd" | "end" | "perk", perkTitle?, perkUrl? }
// — run my event from the phone. Only the event's creator or its co-host can.
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { eventPeople, ownLure, requireCreator } from "@/lib/creator";
import { addDemoCrowd, endEvent, setPerk } from "@/lib/events";
import { handler, parseBody } from "@/lib/http";
import { createPods, endPods } from "@/lib/pods";
import { recapAfterEnd } from "@/lib/stanley-send";

const Body = z.object({
  action: z.enum(["pods", "endpods", "crowd", "end", "perk"]),
  perkTitle: z.string().trim().max(120).optional(),
  perkUrl: z.string().trim().max(500).optional(),
});

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const me = await requireUser(req);
  requireCreator(me);
  const lureId = await ownLure(me, (await ctx.params).id);
  return NextResponse.json(await eventPeople(lureId), { headers: { "cache-control": "no-store" } });
});

export const POST = handler(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const me = await requireUser(req);
  requireCreator(me);
  const lureId = await ownLure(me, (await ctx.params).id);
  const b = await parseBody(req, Body);
  if (b.action === "pods") return NextResponse.json({ ok: true, ...(await createPods(lureId)) });
  if (b.action === "endpods") return NextResponse.json({ ok: true, ...(await endPods(lureId)) });
  if (b.action === "crowd") return NextResponse.json({ ok: true, added: await addDemoCrowd(lureId) });
  if (b.action === "end") {
    await endEvent(lureId);
    after(() => recapAfterEnd(lureId)); // Stanley recap, if the creator connected Stanley
    return NextResponse.json({ ok: true });
  }
  const url = b.perkUrl ? (/^https?:\/\//.test(b.perkUrl) ? b.perkUrl : `https://${b.perkUrl}`) : null;
  await setPerk(lureId, b.perkTitle || null, url);
  return NextResponse.json({ ok: true });
});
