// DELETE /api/connect/:id — disconnect from someone. Removes our edge (and with it the bump
// photo, including its R2 object), any Find state between us (beacons, UWB tokens) and pending
// intros where one of us asked to meet the other. Their people stop showing as my 2nd degree.
// Quiet: no text, no projector ticker line (the graph just refreshes).
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { handler, HttpError } from "@/lib/http";
import { dropSecondDegree } from "@/lib/matches";
import { r2Delete } from "@/lib/r2";
import { emit } from "@/lib/realtime";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const DELETE = handler(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const me = await requireUser(req);
  const { id } = await ctx.params;
  if (!UUID.test(id) || id === me.id) throw new HttpError(404, "not_found");

  const removed = await sql.begin(async (tx) => {
    const rows = await tx<{ photo_key: string | null }[]>`
      delete from edges where (a = ${me.id} and b = ${id}) or (a = ${id} and b = ${me.id})
      returning photo_key`;
    if (!rows.length) return null;
    await tx`delete from beacons where (from_user = ${me.id} and to_user = ${id}) or (from_user = ${id} and to_user = ${me.id})`;
    await tx`delete from uwb_tokens where (user_id = ${me.id} and peer_id = ${id}) or (user_id = ${id} and peer_id = ${me.id})`;
    await tx`delete from intros where state = 'PENDING_BRIDGE'
              and ((requester = ${me.id} and target = ${id}) or (requester = ${id} and target = ${me.id}))`;
    return rows;
  });
  if (!removed) throw new HttpError(404, "not_connected");

  dropSecondDegree(me.id, id);
  for (const r of removed) if (r.photo_key) await r2Delete(r.photo_key).catch(() => {});
  await emit("unedge", { a: me.id, b: id }, [me.id, id]);
  return NextResponse.json({ ok: true });
});
