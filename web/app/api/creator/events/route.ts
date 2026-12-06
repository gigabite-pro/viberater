// POST /api/creator/events — drop an event to my fans (texts every fan with a phone).
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { requireCreator } from "@/lib/creator";
import { createEvent, STAN_HQ } from "@/lib/events";
import { handler, parseBody } from "@/lib/http";

const Body = z.object({
  title: z.string().trim().min(1).max(80),
  place: z.string().trim().max(80).optional(),
  startInMin: z.number().int().min(0).max(24 * 60).default(0),
  hours: z.number().min(0.5).max(24).default(3),
  pinToStanHQ: z.boolean().default(false),
  perkTitle: z.string().trim().max(120).optional(),
  perkUrl: z.string().trim().url().max(500).optional(),
});

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  requireCreator(me);
  const b = await parseBody(req, Body);
  const startsAt = new Date(Date.now() + b.startInMin * 60_000);
  const r = await createEvent(me.id, {
    title: b.title,
    place: b.place || null,
    lat: b.pinToStanHQ ? STAN_HQ.lat : null,
    lng: b.pinToStanHQ ? STAN_HQ.lng : null,
    startsAt,
    endsAt: new Date(startsAt.getTime() + b.hours * 3_600_000),
    perkTitle: b.perkTitle || null,
    perkUrl: b.perkUrl || null,
  });
  return NextResponse.json({ ok: true, ...r });
});
