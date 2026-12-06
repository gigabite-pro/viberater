// Find My Vibe-Rater, UWB mode: swap Nearby Interaction discovery tokens with one person,
// only while we're both checked in to the same live event (see lib/find). Bodies are never
// logged.
//   POST   /api/find/<userId>/uwb { token } — my token for them; returns theirs for me (or null)
//   GET    /api/find/<userId>/uwb           — their token for me (or null)
//   DELETE /api/find/<userId>/uwb           — withdraw my token for them
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { deleteUwbToken, getUwbToken, postUwbToken } from "@/lib/find";
import { handler, HttpError, parseBody } from "@/lib/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

async function peerId(ctx: Ctx) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, "not_found");
  return id;
}

// An archived NIDiscoveryToken is a few hundred bytes of base64.
const Body = z.object({ token: z.string().min(16).max(4096).regex(/^[A-Za-z0-9+/]+={0,2}$/) });

export const POST = handler(async (req: Request, ctx: Ctx) => {
  const me = await requireUser(req);
  const id = await peerId(ctx);
  if (id === me.id) throw new HttpError(400, "bad_request");
  const { token } = await parseBody(req, Body);
  return NextResponse.json(await postUwbToken(me, id, token));
});

export const GET = handler(async (req: Request, ctx: Ctx) => {
  const me = await requireUser(req);
  return NextResponse.json(await getUwbToken(me, await peerId(ctx)));
});

export const DELETE = handler(async (req: Request, ctx: Ctx) => {
  const me = await requireUser(req);
  return NextResponse.json(await deleteUwbToken(me, await peerId(ctx)));
});
