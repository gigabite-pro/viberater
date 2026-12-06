// Moves images stored in Postgres (bytea) into Cloudflare R2 and keeps only the key.
// Needs R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY in web/.env.local.
//   npx tsx scripts/r2-move.mts            (dry run: counts only)
//   npx tsx scripts/r2-move.mts --apply
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
for (const l of readFileSync("web/.env.local", "utf8").split("\n")) { const i = l.indexOf("="); if (i > 0) process.env[l.slice(0, i)] = l.slice(i + 1).trim(); }
const r2: any = await import("../web/lib/r2.ts");
const R = { ...r2.default, ...r2 };
const postgres = (await import("postgres")).default;
const sql = postgres(process.env.DATABASE_URL!, { prepare: false, max: 1, onnotice: () => {} });
const apply = process.argv.includes("--apply");

const avatars = await sql<{ id: string; avatar_jpeg: Buffer }[]>`select id, avatar_jpeg from users where avatar_jpeg is not null and avatar_key is null`;
const photos = await sql<{ a: string; b: string; photo_jpeg: Buffer }[]>`
  select least(a, b) as a, greatest(a, b) as b, photo_jpeg from edges where photo_jpeg is not null and photo_key is null`;
console.log(`in Postgres: ${avatars.length} profile photos, ${photos.length} bump photos`);
if (!apply) { console.log("dry run. Re-run with --apply to move them."); await sql.end(); process.exit(0); }
if (!R.r2Configured()) { console.log("R2 isn't configured: add the R2_* vars to web/.env.local first."); await sql.end(); process.exit(1); }

for (const u of avatars) {
  const key = `avatars/${u.id}/${randomBytes(8).toString("hex")}.jpg`;
  await R.r2Put(key, u.avatar_jpeg);
  if (!(await R.r2Get(key))) throw new Error("verify failed for an avatar");
  await sql`update users set avatar_key = ${key}, avatar_jpeg = null where id = ${u.id}`;
}
for (const e of photos) {
  const key = `bump/${e.a}_${e.b}/${randomBytes(8).toString("hex")}.jpg`;
  await R.r2Put(key, e.photo_jpeg);
  if (!(await R.r2Get(key))) throw new Error("verify failed for a bump photo");
  await sql`update edges set photo_key = ${key}, photo_jpeg = null where least(a, b) = ${e.a} and greatest(a, b) = ${e.b}`;
}
console.log(`moved ${avatars.length} profile photos and ${photos.length} bump photos to R2`);
await sql.end(); process.exit(0);
