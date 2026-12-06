// GET /api/me — the user's own profile plus the Privacy Receipt (exactly what's stored).
// PATCH /api/me — finish signup after Google: phone (required for intros), IG, name, toggle.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { artistKey, clientHash, entityId } from "@viberater/shared";
import { demoItems } from "@/lib/demo";
import { firstName, handler, HttpError, parseBody } from "@/lib/http";
import { normalizePhone } from "@/lib/phone";
import { emit } from "@/lib/realtime";
import { avatarUrl } from "@/lib/avatar";
import { syncedCounts } from "@/lib/synced";
import { upgradeUsername } from "@/lib/username";
import { pepper } from "@/lib/pepper";

/**
 * Names for a server-built demo profile, index-aligned with what's STORED (not with the
 * server's current item order, which drifts when a feed changes). Hashes are named from the
 * demo item list plus this user's stored synced_items. Only when every stored hash has a
 * name: if the phone uploaded something the server can't name (a typed artist, a phone-only
 * app), this returns undefined and the phone's own list wins.
 */
async function demoNamesFor(userId: string, stored: string[]): Promise<string[] | undefined> {
  if (!stored.length) return undefined;
  const [items, rows] = await Promise.all([
    demoItems(userId),
    sql<{ kind: string; ext_id: string; name: string; meta: { artists?: string[] } }[]>`
      select kind, ext_id, name, meta from synced_items where user_id = ${userId}`,
  ]);
  const keyed: { key: string; name: string }[] = [...items];
  for (const r of rows) {
    if (r.kind === "artist") keyed.push({ key: entityId.spotifyArtist(artistKey(r.name)), name: r.name });
    if (r.kind === "channel") keyed.push({ key: entityId.youtubeChannel(r.ext_id), name: r.name });
    const main = r.kind === "track" ? r.meta?.artists?.[0] : undefined;
    if (main) keyed.push({ key: entityId.spotifyArtist(artistKey(main)), name: main });
  }
  const byHash = new Map<string, string>();
  for (const i of keyed) {
    const h = pepper(clientHash(i.key));
    if (!byHash.has(h)) byHash.set(h, i.name);
  }
  const names = stored.map((h) => byHash.get(h));
  return names.every((n): n is string => n !== undefined) ? names : undefined;
}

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
    demoItemNames: row.simulate_extras ? await demoNamesFor(me.id, me.entity_hashes) : undefined,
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
