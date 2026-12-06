// GET /api/find/<userId> — their live location, only if we're both at the same live event.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { locate } from "@/lib/find";
import { handler, HttpError } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const me = await requireUser(req);
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, "not_found");
  return NextResponse.json(await locate(me, id));
});
