// POST /api/bump — pairs two phones on SERVER receive time (±1.5s, same scope, nearby).
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { firstName, handler, HttpError, parseBody } from "@/lib/http";
import { emit } from "@/lib/realtime";
import { avatarInfo, avatarUrl } from "@/lib/avatar";
import { dropSecondDegree } from "@/lib/matches";

const Body = z.object({
  g: z.number().min(0).max(20),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  scope: z.string().trim().min(1).max(64).default("global"),
});

const MIN_G = 2.2;
const WAIT_MS = 2000;

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  const body = await parseBody(req, Body);
  if (body.g < MIN_G) throw new HttpError(400, "weak_bump");

  const [{ bump_id, partner }] = await sql<{ bump_id: string; partner: string | null }[]>`
    select * from pair_bump(${me.id}, ${body.lat ?? null}, ${body.lng ?? null}, ${body.scope}, ${body.g})`;

  let partnerId = partner;
  if (partnerId) {
    const [p] = await sql<{ name: string }[]>`select name from users where id = ${partnerId}`;
    await emit("edge", { a: me.id, aName: firstName(me.name), b: partnerId, bName: firstName(p.name), source: "bump" }, [me.id, partnerId]);
  } else {
    // One-phone testing: an armed stand-in bumps back right now (same scope and place). Arming
    // needs the demo key on Vercel (/api/dev/stand-in), so this is one cheap delete otherwise.
    const [stand] = await sql<{ partner_id: string }[]>`
      delete from bump_standins where user_id = ${me.id} and until > now() returning partner_id`;
    if (stand) {
      const [ghost] = await sql<{ partner: string | null }[]>`
        select partner from pair_bump(${stand.partner_id}, ${body.lat ?? null}, ${body.lng ?? null}, ${body.scope}, ${body.g})`;
      if (ghost?.partner === me.id) {
        partnerId = stand.partner_id;
        const [p] = await sql<{ name: string }[]>`select name from users where id = ${partnerId}`;
        await emit("edge", { a: me.id, aName: firstName(me.name), b: partnerId, bName: firstName(p.name), source: "bump" }, [me.id, partnerId]);
      }
    }
  }
  if (!partnerId) {
    // First phone in: wait briefly for the other phone's request to pair us.
    const deadline = Date.now() + WAIT_MS;
    while (!partnerId && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 200));
      [{ bump_partner: partnerId }] = await sql<{ bump_partner: string | null }[]>`select bump_partner(${bump_id})`;
    }
  }

  if (!partnerId) return NextResponse.json({ paired: false });
  dropSecondDegree(me.id, partnerId);
  const [p] = await sql<{ id: string; name: string; username: string; ig: string | null }[]>`
    select id, name, username, ig from users where id = ${partnerId}`;
  const face = (await avatarInfo([p.id])).get(p.id);
  return NextResponse.json({ paired: true, partner: { ...p, name: firstName(p.name), avatarUrl: avatarUrl(p.id, face?.v) } });
});
