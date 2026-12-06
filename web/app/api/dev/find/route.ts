// POST /api/dev/find { username, meters?, beaconMe?, walk? } — one-phone testing: place that
// person ~N metres from my last ping at my event; `walk` makes them walk toward me (~1.5 m/s)
// and flash my screen on arrival; `beaconMe` flashes my screen now. On Vercel only with the demo key.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { devPlace } from "@/lib/find";
import { handler, HttpError, parseBody } from "@/lib/http";
import { requireDemoKey } from "@/lib/demo-key";

const Body = z.object({
  username: z.string().trim().toLowerCase().min(1).max(40),
  meters: z.number().min(1).max(500).default(25),
  beaconMe: z.boolean().default(false),
  walk: z.boolean().default(false),
});

export const POST = handler(async (req: Request) => {
  requireDemoKey(req);
  const me = await requireUser(req);
  const body = await parseBody(req, Body);
  const [o] = await sql<{ id: string }[]>`select id from users where username = ${body.username} and id <> ${me.id}`;
  if (!o) throw new HttpError(404, "no_such_user");
  return NextResponse.json(await devPlace(me, o.id, body.meters, body.beaconMe, body.walk));
});
