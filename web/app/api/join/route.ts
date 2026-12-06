// POST /api/join — creates (or re-claims by phone) a user and returns a device secret.
// Hackathon tradeoff: re-claiming by phone has no SMS verification yet (roadmap).
import { NextResponse } from "next/server";
import { z } from "zod";
import { newDeviceSecret } from "@/lib/auth";
import { sql } from "@/lib/db";
import { firstName, handler, HttpError, parseBody } from "@/lib/http";
import { normalizePhone } from "@/lib/phone";
import { emit } from "@/lib/realtime";
import { withFreshUsername } from "@/lib/username";

const Body = z.object({
  name: z.string().trim().min(1).max(60),
  phone: z.string().max(30),
  ig: z.string().trim().max(40).optional(),
  discoverable: z.boolean().default(true),
  creator: z.string().trim().max(40).optional(), // creator username from ?creator=
});

export const POST = handler(async (req: Request) => {
  const body = await parseBody(req, Body);
  const phone = normalizePhone(body.phone);
  if (!phone) throw new HttpError(400, "bad_phone");
  const ig = body.ig?.replace(/^@/, "") || null;

  const [creator] = body.creator
    ? await sql<{ id: string }[]>`select id from users where username = ${body.creator} and is_creator`
    : [];
  const { secret, hash } = newDeviceSecret();

  const [user] = await withFreshUsername(body.name, "viber", (username) => sql<{ id: string; username: string; inserted: boolean }[]>`
    insert into users (username, name, phone, ig, discoverable, creator_id, device_secret_hash)
    values (${username}, ${body.name}, ${phone}, ${ig}, ${body.discoverable},
            ${creator?.id ?? null}, ${hash})
    on conflict (phone) do update set
      device_secret_hash = excluded.device_secret_hash,
      name = excluded.name,
      ig = coalesce(excluded.ig, users.ig),
      discoverable = excluded.discoverable,
      creator_id = coalesce(users.creator_id, excluded.creator_id),
      updated_at = now()
    returning id, username, (xmax = 0) as inserted`);

  if (creator && user.inserted) {
    await sql`insert into edges (a, b, source) values (${user.id}, ${creator.id}, 'stan') on conflict do nothing`;
  }
  if (user.inserted) await emit("user_joined", { userId: user.id, name: firstName(body.name) });

  return NextResponse.json({ userId: user.id, username: user.username, secret, isNew: user.inserted });
});
