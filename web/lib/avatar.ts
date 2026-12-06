// Profile photos are served from GET /api/avatar/<id>?v=&s= where `s` is an HMAC the
// server only hands out to people allowed to see that face (you, your friends, and a
// 2nd-degree match once the bridge said YES). Blurred matches get the 8px tiny only.
import { sql } from "./db";
import { pairToken } from "./pepper";

export function avatarSig(userId: string, v: number): string {
  return pairToken("avatar", userId, String(v)).slice(0, 20);
}

/** Relative URL (the app prefixes its API base). Null when the user has no photo. */
export function avatarUrl(userId: string, v: number | null | undefined): string | null {
  if (!v) return null;
  return `/api/avatar/${userId}?v=${v}&s=${avatarSig(userId, v)}`;
}

export interface AvatarInfo {
  v: number;
  tiny: string | null;
}

export async function avatarInfo(ids: string[]): Promise<Map<string, AvatarInfo>> {
  if (ids.length === 0) return new Map();
  const rows = await sql<{ id: string; avatar_v: number; avatar_tiny: string | null }[]>`
    select id, avatar_v, avatar_tiny from users where id = any(${ids}) and (avatar_jpeg is not null or avatar_key is not null)`;
  return new Map(rows.map((r) => [r.id, { v: r.avatar_v, tiny: r.avatar_tiny }]));
}
