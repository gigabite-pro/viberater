// Applies supabase/migrations/*.sql in order to DATABASE_URL, once each (tracked in
// schema_migrations). Works for local docker and Supabase cloud — no psql needed.
//   DATABASE_URL=postgres://… npx tsx scripts/migrate.mts
// For Supabase use the SESSION pooler (port 5432) or direct URL here; the app itself
// uses the transaction pooler (6543).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";

const url = process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:54329/postgres";
const dir = join(import.meta.dirname, "..", "supabase", "migrations");
const sql = postgres(url, { prepare: false, max: 1, onnotice: () => {} });

await sql`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`;
const done = new Set((await sql<{ name: string }[]>`select name from schema_migrations`).map((r) => r.name));
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
console.log(`target: ${new URL(url).host}`);
for (const f of files) {
  if (done.has(f)) {
    console.log(`  skip  ${f}`);
    continue;
  }
  await sql.begin(async (tx) => {
    await tx.unsafe(readFileSync(join(dir, f), "utf8"));
    await tx`insert into schema_migrations (name) values (${f})`;
  });
  console.log(`  apply ${f}`);
}
await sql.end();
