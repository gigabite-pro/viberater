// POST /api/dev/stand-in { username } — one-phone testing: my next bump within 60s pairs
// with that person as if they bumped back. DELETE disarms. Never on Vercel.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { firstName, handler, HttpError, parseBody } from "@/lib/http";

const Body = z.object({ username: z.string().trim().toLowerCase().min(1).max(40) });

export const POST = handler(async (req: Request) => {
  if (process.env.VERCEL) throw new HttpError(404, "not_found");
  const me = await requireUser(req);
  const { username } = await parseBody(req, Body);
  const [p] = await sql<{ id: string; name: string }[]>`select id, name from users where username = ${username} and id <> ${me.id}`;
  if (!p) throw new HttpError(404, "no_such_user");
  await sql`insert into bump_standins (user_id, partner_id, until) values (${me.id}, ${p.id}, now() + interval '60 seconds')
            on conflict (user_id) do update set partner_id = excluded.partner_id, until = excluded.until`;
  return NextResponse.json({ ok: true, partner: firstName(p.name), seconds: 60 });
});

export const DELETE = handler(async (req: Request) => {
  const me = await requireUser(req);
  await sql`delete from bump_standins where user_id = ${me.id}`;
  return NextResponse.json({ ok: true });
});
