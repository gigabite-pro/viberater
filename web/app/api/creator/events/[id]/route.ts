// POST /api/creator/events/<id> { action: "pods" | "crowd" | "end" | "perk", perkTitle?, perkUrl? }
// — run my event from the phone. Only the event's own creator can.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { ownLure, requireCreator } from "@/lib/creator";
import { addDemoCrowd, endEvent, setPerk } from "@/lib/events";
import { handler, parseBody } from "@/lib/http";
import { createPods } from "@/lib/pods";

const Body = z.object({
  action: z.enum(["pods", "crowd", "end", "perk"]),
  perkTitle: z.string().trim().max(120).optional(),
  perkUrl: z.string().trim().max(500).optional(),
});

export const POST = handler(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const me = await requireUser(req);
  requireCreator(me);
  const lureId = await ownLure(me, (await ctx.params).id);
  const b = await parseBody(req, Body);
  if (b.action === "pods") return NextResponse.json({ ok: true, ...(await createPods(lureId)) });
  if (b.action === "crowd") return NextResponse.json({ ok: true, added: await addDemoCrowd(lureId) });
  if (b.action === "end") {
    await endEvent(lureId);
    return NextResponse.json({ ok: true });
  }
  const url = b.perkUrl ? (/^https?:\/\//.test(b.perkUrl) ? b.perkUrl : `https://${b.perkUrl}`) : null;
  await setPerk(lureId, b.perkTitle || null, url);
  return NextResponse.json({ ok: true });
});
