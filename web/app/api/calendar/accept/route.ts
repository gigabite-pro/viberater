// POST /api/calendar/accept { people: [{ userId, token }] } — turns the suggestions the
// user confirmed into 1st-degree edges. Tokens prove the server suggested that pair.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { firstName, handler, HttpError, parseBody } from "@/lib/http";
import { pairToken } from "@/lib/pepper";
import { emit } from "@/lib/realtime";
import { dropSecondDegree } from "@/lib/matches";

const Body = z.object({
  people: z.array(z.object({ userId: z.string().uuid(), token: z.string().length(32) })).min(1).max(50),
});

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  const { people } = await parseBody(req, Body);
  if (people.some((p) => p.token !== pairToken("cal", me.id, p.userId))) throw new HttpError(403, "bad_token");

  let added = 0;
  for (const p of people) {
    const inserted = await sql`
      insert into edges (a, b, source) values (${me.id}, ${p.userId}, 'calendar')
      on conflict do nothing returning a`;
    if (inserted.length) {
      added += 1;
      dropSecondDegree(me.id, p.userId);
      const [other] = await sql<{ name: string }[]>`select name from users where id = ${p.userId}`;
      await emit("edge", { a: me.id, aName: firstName(me.name), b: p.userId, bName: firstName(other?.name ?? ""), source: "calendar" }, [me.id, p.userId]);
    }
  }
  return NextResponse.json({ added });
});
