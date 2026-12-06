// Builds a demo account's vibe server-side from its REAL YouTube (live, or Composio-log
// fallback) + REAL Gmail receipts + the SIMULATED other apps (shared/src/demo.ts), and
// turns on `simulate_extras`. Items are uploaded in demoItems() order, which /api/me also
// returns as `demoItemNames` so the phone can decode "You both love X".
//   npx tsx scripts/demo-me.ts <userId>
import { readFileSync } from "node:fs";
import postgres from "postgres";
import {
  clientHash, dataConfidence, mergePicks, pepperHash, picksToVector, SIMULATED_SOURCES, toPgVector,
} from "@viberater/shared";

for (const l of readFileSync("web/.env.local", "utf8").split("\n")) {
  const i = l.indexOf("=");
  if (i > 0) process.env[l.slice(0, i)] = l.slice(i + 1).trim();
}
const PEPPER = process.env.HASH_PEPPER ?? "dev-pepper-not-secret";
const sql = postgres(process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:54329/postgres", { prepare: false });

const load = async (p: string) => {
  const m: any = await import(p);
  return m.default && !Object.keys(m).some((k) => k !== "default") ? m.default : { ...m.default, ...m };
};

async function main() {
  const userId = process.argv[2];
  if (!userId) throw new Error("usage: npx tsx scripts/demo-me.ts <userId>");
  const composio = await load("../web/lib/composio.ts");
  const receipts = await load("../web/lib/receipts.ts");
  const llm = await load("../web/lib/llm.ts");
  const demo = await load("../web/lib/demo.ts");

  const items: { key: string; name: string }[] = await demo.demoItems(userId);
  const channels = items.filter((i) => i.key.startsWith("yt:channel:"));
  const artists = items.filter((i) => i.key.startsWith("spotify:artist:"));
  console.log(`youtube channels: ${channels.length} | spotify artists: ${artists.length} | simulated items: ${items.length - channels.length - artists.length}`);

  const modelPicks = channels.length || artists.length
    ? await llm.extractInterests({ artists: artists.map((a) => ({ name: a.name })), channels: channels.map((c) => ({ name: c.name })) })
    : [];
  let receiptPicks = [];
  try {
    const src = await composio.fetchVibeReceipts(userId);
    receiptPicks = receipts.receiptPicks(src);
    console.log("gmail receipts:", src.map((s: any) => `${s.label}×${s.count}`).join(", ") || "(none)");
  } catch (e: any) {
    console.log("gmail receipts unavailable:", e.code ?? e.message);
  }

  const picks = mergePicks(modelPicks, receiptPicks, ...SIMULATED_SOURCES.map((s) => s.picks));
  const hashes = items.map((i) => pepperHash(PEPPER, clientHash(i.key)));
  const tags = picks.filter((p) => p.weight >= 2).map((p) => p.slug);

  const [row] = await sql<{ name: string }[]>`
    update users set vibe = ${toPgVector(picksToVector(picks))}::vector, tags = ${tags}, entity_hashes = ${hashes},
           confidence = ${dataConfidence(picks.length)}, simulate_extras = true, updated_at = now()
     where id = ${userId} returning name`;
  if (!row) throw new Error("no such user");
  await sql`select refresh_centroid()`;
  console.log(`${row.name}: ${picks.length} interests (${tags.length} strong: ${tags.join(", ")}) | ${hashes.length} items`);
  await sql.end();
  process.exit(0);
}

main().catch(async (e) => {
  console.error(e.message ?? e);
  await sql.end();
  process.exit(1);
});
