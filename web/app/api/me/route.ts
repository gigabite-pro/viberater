// GET /api/me — the user's own profile plus the Privacy Receipt (exactly what's stored).
// PATCH /api/me — finish signup after Google: phone (required for intros), IG, name, toggle.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { demoItems } from "@/lib/demo";
import { firstName, handler, HttpError, parseBody } from "@/lib/http";
import { normalizePhone } from "@/lib/phone";
import { emit } from "@/lib/realtime";
import { avatarUrl } from "@/lib/avatar";
import { syncedCounts } from "@/lib/synced";
import { upgradeUsername } from "@/lib/username";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);
  const [row] = await sql<{ vibe: string | null; simulate_extras: boolean; avatar_v: number; has_avatar: boolean }[]>`
    select vibe::text, simulate_extras, avatar_v, (avatar_jpeg is not null or avatar_key is not null) as has_avatar from users where id = ${me.id}`;
  const synced = await syncedCounts(me.id);
  return NextResponse.json({
    id: me.id,
    username: me.username,
    name: me.name,
    ig: me.ig,
    discoverable: me.discoverable,
    isCreator: me.is_creator,
    hasPhone: Boolean(me.phone),
    simulateExtras: row.simulate_extras,
    // Demo accounts only: names of the server-built items, in upload order (for decoding).
    demoItemNames: row.simulate_extras ? (await demoItems(me.id)).map((i) => i.name) : undefined,
    avatarUrl: row.has_avatar ? avatarUrl(me.id, row.avatar_v) : null,
    receipt: {
      vibe: row.vibe ? JSON.parse(row.vibe) : null,
      tags: me.tags,
      entityHashes: me.entity_hashes.length,
      confidence: me.confidence,
      // Synced Spotify/YouTube items the server holds (synced_items).
      synced,
      rawDataStored: synced.artists + synced.tracks + synced.channels > 0,
    },
  });
});

const Patch = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  phone: z.string().max(30).optional(),
  ig: z.string().trim().max(40).optional(),
  discoverable: z.boolean().optional(),
  /** Turn creator mode on for this account (or off). */
  isCreator: z.boolean().optional(),
});

export const PATCH = handler(async (req: Request) => {
  const me = await requireUser(req);
  const body = await parseBody(req, Patch);
  const phone = body.phone !== undefined ? normalizePhone(body.phone) : undefined;
  if (body.phone !== undefined && !phone) throw new HttpError(400, "bad_phone");
  if (phone) {
    const [taken] = await sql<{ id: string }[]>`select id from users where phone = ${phone} and id <> ${me.id}`;
    if (taken) throw new HttpError(409, "phone_taken");
  }
  const name = body.name ?? me.name;
  const wasOnboarded = Boolean(me.phone) && Boolean(me.name);
  const [row] = await sql<{ onboarded: boolean }[]>`
    update users set
      name = ${name},
      phone = coalesce(${phone ?? null}, phone),
      ig = coalesce(${body.ig?.replace(/^@/, "") || null}, ig),
      discoverable = coalesce(${body.discoverable ?? null}, discoverable),
      is_creator = coalesce(${body.isCreator ?? null}, is_creator),
      onboarded = (coalesce(${phone ?? null}, phone) is not null and ${name} <> ''),
      updated_at = now()
    where id = ${me.id}
    returning onboarded`;
  if (row.onboarded && !wasOnboarded) await emit("user_joined", { userId: me.id, name: firstName(name) });
  const username = await upgradeUsername(me.id, me.username, name);
  return NextResponse.json({ ok: true, onboarded: row.onboarded, username });
});
