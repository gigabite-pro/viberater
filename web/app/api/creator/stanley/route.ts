// GET  /api/creator/stanley — my Stanley hookup: status, recent sends, Stanley's replies, and a
//      preview of the recap (also an sms: link that texts it to Stanley from my own phone).
// POST /api/creator/stanley { action: "save", phone?, autoRecap?, includePhotos? }
//                           { action: "send" }        → push the recap into Stanley now
//                           { action: "connect" }     → { url } of Stanley's consent page (MCP)
//                           { action: "disconnect" }  → forget the MCP tokens
// Aggregates only (see lib/stanley-send.ts).
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { requireCreator } from "@/lib/creator";
import { sql } from "@/lib/db";
import { handler, parseBody } from "@/lib/http";
import { disconnectStanleyMcp, startStanleyOAuth } from "@/lib/stanley-oauth";
import { sendToStanley, setStanleyLink, smsHref, stanleyStatus } from "@/lib/stanley-send";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save"),
    phone: z.string().max(40).nullable().optional(),
    autoRecap: z.boolean().optional(),
    includePhotos: z.boolean().optional(),
  }),
  z.object({ action: z.literal("send") }),
  z.object({ action: z.literal("connect") }),
  z.object({ action: z.literal("disconnect") }),
]);

const noStore = { headers: { "cache-control": "no-store" } };

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  requireCreator(me);
  const [status, preview] = await Promise.all([stanleyStatus(me.id), sendToStanley(me.id, { kind: "manual", dryRun: true })]);
  const [row] = await sql<{ phone: string | null }[]>`select phone from stanley_links where creator_id = ${me.id}`;
  const body = preview.body ?? null;
  return NextResponse.json(
    { ...status, preview: body, textFromPhone: row?.phone && body ? smsHref(row.phone, body.split("\n\n--- Full")[0]!) : null },
    noStore,
  );
});

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  requireCreator(me);
  const b = await parseBody(req, Body);
  if (b.action === "save") return NextResponse.json({ ok: true, link: await setStanleyLink(me.id, b) }, noStore);
  if (b.action === "connect") return NextResponse.json({ ok: true, url: await startStanleyOAuth(me.id, null) }, noStore);
  if (b.action === "disconnect") {
    await disconnectStanleyMcp(me.id);
    return NextResponse.json({ ok: true }, noStore);
  }
  return NextResponse.json(await sendToStanley(me.id, { kind: "manual" }), noStore);
});
