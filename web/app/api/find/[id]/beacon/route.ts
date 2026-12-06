// POST /api/find/<userId>/beacon — make their screen flash for ~20s (same live event only).
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { beacon } from "@/lib/find";
import { handler, HttpError } from "@/lib/http";

export const POST = handler(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const me = await requireUser(req);
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, "not_found");
  return NextResponse.json(await beacon(me, id));
});
