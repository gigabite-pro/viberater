// GET /api/find/uwb/incoming — who is trying to find me with UWB right now (their discovery
// token for me, same live event only). The app polls this while open and answers on its own.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { incomingUwb } from "@/lib/find";
import { handler } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  return NextResponse.json({ finders: await incomingUwb(me) });
});
