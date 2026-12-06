// POST /api/bump/photo { partnerId, jpeg } — the 20-second bump photo (base64 JPEG).
// Accepted only shortly after a real bump between the two. Skipping it changes nothing.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { handler, parseBody } from "@/lib/http";
import { saveBumpPhoto } from "@/lib/photos";

const Body = z.object({ partnerId: z.string().uuid(), jpeg: z.string().min(100) });

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  const { partnerId, jpeg } = await parseBody(req, Body);
  return NextResponse.json({ ok: true, ...(await saveBumpPhoto(me, partnerId, jpeg)) });
});
