import { sha256 } from "@noble/hashes/sha2";
import { hmac } from "@noble/hashes/hmac";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";

/** Stable entity IDs the phone hashes before upload. */
export const entityId = {
  spotifyArtist: (id: string) => `spotify:artist:${id}`,
  youtubeChannel: (id: string) => `yt:channel:${id}`,
  tag: (slug: string) => `tag:${slug}`,
};

/**
 * Hash key for an artist: trim, lowercase, collapse whitespace (diacritics kept).
 * Synced, typed and seeded artists all go through this so one artist is one hash.
 * Equals `name.toLowerCase()` for plain seed names. After the hackathon: switch to
 * real Spotify ids plus a name alias.
 */
export function artistKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Client-side hash. Runs on the phone (and in the web /tap flow). */
export function clientHash(id: string): string {
  return bytesToHex(sha256(utf8ToBytes(`vr1|${id}`)));
}

/** Server-side: what actually gets stored. A leaked DB can't be dictionary-reversed without the pepper. */
export function pepperHash(pepper: string, clientHashHex: string): string {
  return bytesToHex(hmac(sha256, utf8ToBytes(pepper), utf8ToBytes(clientHashHex)));
}

export function isHexHash(s: string): boolean {
  return /^[0-9a-f]{64}$/.test(s);
}
