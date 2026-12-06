// POST /api/connect — QR / link fallback when a bump misses.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { firstName, handler, HttpError, parseBody } from "@/lib/http";
import { emit } from "@/lib/realtime";
import { avatarInfo, avatarUrl } from "@/lib/avatar";
import { dropSecondDegree } from "@/lib/matches";

const Body = z.object({ username: z.string().trim().min(1).max(40) });

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  const { username } = await parseBody(req, Body);
  const [other] = await sql<{ id: string; name: string }[]>`select id, name from users where username = ${username}`;
  if (!other || other.id === me.id) throw new HttpError(404, "not_found");
  const inserted = await sql`insert into edges (a, b, source) values (${me.id}, ${other.id}, 'qr') on conflict do nothing returning a`;
  if (inserted.length) {
    dropSecondDegree(me.id, other.id);
    await emit("edge", { a: me.id, aName: firstName(me.name), b: other.id, bName: firstName(other.name), source: "qr" }, [me.id, other.id]);
  }
  const face = (await avatarInfo([other.id])).get(other.id);
  return NextResponse.json({
    paired: true,
    partner: { id: other.id, name: firstName(other.name), username, avatarUrl: avatarUrl(other.id, face?.v) },
  });
});
