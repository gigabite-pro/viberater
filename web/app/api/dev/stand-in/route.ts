// POST /api/dev/stand-in — one-phone bumps: my next bump within 60s pairs with that person as
// if they bumped back. DELETE disarms. On Vercel only with the demo key (lib/demo-key.ts).
//   { username }  an existing person, by connect code
//   { name }      someone I just met who isn't on Vibe-Rater: always creates a NEW person
//                 (first name only, no phone, never texted, origin 'met'), so a real "Emma" never
//                 lands on seed Emma. They stay off the projector graph (stage_hidden) until a
//                 bump photo with them is saved (trigger in migration 0021).
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { firstName, handler, HttpError, parseBody } from "@/lib/http";
import { requireDemoKey } from "@/lib/demo-key";
import { withFreshUsername } from "@/lib/username";

const Body = z.union([
  z.object({ username: z.string().trim().toLowerCase().min(1).max(40) }),
  z.object({ name: z.string().trim().min(1).max(40) }),
]);

const tidy = (n: string) => {
  const f = firstName(n.trim());
  return f.charAt(0).toUpperCase() + f.slice(1);
};

export const POST = handler(async (req: Request) => {
  requireDemoKey(req);
  const me = await requireUser(req);
  const body = await parseBody(req, Body);
  let p: { id: string; name: string; username: string } | undefined;
  if ("name" in body) {
    const name = tidy(body.name);
    if (!/\p{L}/u.test(name)) throw new HttpError(400, "bad_name");
    p = await withFreshUsername(name, "friend", async (username) => {
      const [row] = await sql<{ id: string; name: string; username: string }[]>`
        insert into users (username, name, origin, stage_hidden)
        values (${username}, ${name}, 'met', true)
        returning id, name, username`;
      return row;
    });
  } else {
    [p] = await sql<{ id: string; name: string; username: string }[]>`
      select id, name, username from users where username = ${body.username} and id <> ${me.id}`;
  }
  if (!p) throw new HttpError(404, "no_such_user");
  await sql`insert into bump_standins (user_id, partner_id, until) values (${me.id}, ${p.id}, now() + interval '60 seconds')
            on conflict (user_id) do update set partner_id = excluded.partner_id, until = excluded.until`;
  return NextResponse.json({ ok: true, partner: firstName(p.name), username: p.username, seconds: 60 });
});

export const DELETE = handler(async (req: Request) => {
  const me = await requireUser(req);
  await sql`delete from bump_standins where user_id = ${me.id}`;
  return NextResponse.json({ ok: true });
});
