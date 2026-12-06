// POST /api/intro — "Request Intro": texts the bridge for a YES/NO vouch.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { handler, parseBody } from "@/lib/http";
import { requestIntro } from "@/lib/intros";

const Body = z.object({
  targetId: z.string().uuid(),
  /** Written on/for the requester's phone from decoded shared items (optional). */
  opener: z.string().trim().max(300).optional(),
});

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  const { targetId, opener } = await parseBody(req, Body);
  return NextResponse.json(await requestIntro(me, targetId, opener));
});
