// GET /api/find/beacons — who is flashing my screen right now.
// DELETE /api/find/beacons?from=<userId> — "They found me": stop that flash.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ackBeacon, incoming } from "@/lib/find";
import { handler, HttpError } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  return NextResponse.json({ beacons: await incoming(me) });
});

export const DELETE = handler(async (req: Request) => {
  const me = await requireUser(req);
  const from = new URL(req.url).searchParams.get("from") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(from)) throw new HttpError(400, "bad_request");
  return NextResponse.json(await ackBeacon(me, from));
});
