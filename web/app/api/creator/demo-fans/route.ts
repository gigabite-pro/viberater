// POST /api/creator/demo-fans — demo helper: seed people (fake numbers) become my fans.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { loadDemoFans, requireCreator } from "@/lib/creator";
import { handler } from "@/lib/http";

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  requireCreator(me);
  return NextResponse.json({ ok: true, added: await loadDemoFans(me) });
});
