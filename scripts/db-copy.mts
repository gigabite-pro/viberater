// Copies every public table from one Postgres to another (same schema), replacing the
// target's rows. Used to run the demo on the local Postgres (no venue Wi-Fi in the data
// path) and to push it back to Supabase afterwards.
//   npx tsx scripts/db-copy.mts cloud-to-local     (reads DATABASE_URL from web/.env.local)
//   npx tsx scripts/db-copy.mts local-to-cloud
import { readFileSync } from "node:fs";
import postgres from "postgres";

const LOCAL = "postgres://postgres:postgres@localhost:54329/postgres";
let cloud = process.env.CLOUD_DATABASE_URL ?? "";
if (!cloud) for (const l of readFileSync("web/.env.local", "utf8").split("\n")) {
  if (l.startsWith("CLOUD_DATABASE_URL=")) cloud = l.slice(19).trim();
  else if (!cloud && l.startsWith("DATABASE_URL=") && !l.includes("localhost")) cloud = l.slice(13).trim();
}
const dir = process.argv[2];
if (!cloud || (dir !== "cloud-to-local" && dir !== "local-to-cloud")) {
  console.log("usage: npx tsx scripts/db-copy.mts cloud-to-local|local-to-cloud");
  process.exit(1);
}
const [fromUrl, toUrl] = dir === "cloud-to-local" ? [cloud, LOCAL] : [LOCAL, cloud];
const from = postgres(fromUrl, { prepare: false, max: 1, onnotice: () => {} });
const to = postgres(toUrl, { prepare: false, max: 1, onnotice: () => {} });

const listTables = async (db: postgres.Sql) =>
  (
    await db<{ t: string }[]>`select table_name as t from information_schema.tables
      where table_schema = 'public' and table_type = 'BASE TABLE' and table_name <> 'schema_migrations' order by 1`
  ).map((r) => r.t);
// Only tables both sides have (one side may be a migration ahead, e.g. 0014's
// entity_hash_counts). Derived tables are rebuilt on the target below instead of copied.
const DERIVED = new Set(["entity_hash_counts"]);
const targetTables = new Set(await listTables(to));
const tables = (await listTables(from)).filter((t) => targetTables.has(t) && !DERIVED.has(t));

await to.begin(async (tx) => {
  // Skip FK checks while loading (tables arrive in any order).
  await tx`set local session_replication_role = replica`;
  await tx.unsafe(`truncate ${tables.map((t) => `"${t}"`).join(", ")} cascade`);
  for (const t of tables) {
    const rows = await from.unsafe(`select row_to_json(x)::text as j from "${t}" x`);
    for (let i = 0; i < rows.length; i += 200) {
      const batch = `[${rows.slice(i, i + 200).map((r) => r.j).join(",")}]`;
      await tx.unsafe(`insert into "${t}" select * from json_populate_recordset(null::"${t}", ($1::text)::json)`, [batch]);
    }
    // Keep serial ids ahead of the copied rows.
    const serials = await tx<{ col: string }[]>`
      select column_name as col from information_schema.columns
       where table_schema = 'public' and table_name = ${t} and column_default like 'nextval%'`;
    for (const { col } of serials) {
      await tx.unsafe(`select setval(pg_get_serial_sequence('"${t}"', '${col}'), coalesce((select max("${col}") from "${t}"), 0) + 1, false)`);
    }
    console.log(`${t.padEnd(16)} ${rows.length}`);
  }
  // Triggers are off while copying (replica mode): rebuild the hash popularity counts.
  if (targetTables.has("entity_hash_counts")) {
    await tx`set local session_replication_role = origin`;
    await tx`select rebuild_entity_hash_counts()`;
    console.log("entity_hash_counts rebuilt");
  }
});
await from.end();
await to.end();
console.log(`done: ${dir}`);
