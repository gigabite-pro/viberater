// Compares the local demo DB with the cloud DB: schema (columns), migrations and row counts per table.
//   npx tsx scripts/db-compare.mts   (reads CLOUD_DATABASE_URL from web/.env.local; uses the session pooler)
import { readFileSync } from "node:fs";
import postgres from "postgres";
const env = readFileSync("web/.env.local","utf8");
const cloud = env.match(/^CLOUD_DATABASE_URL=(.*)$/m)![1].trim().replace(":6543/",":5432/");
const L = postgres("postgres://postgres:postgres@localhost:54329/postgres",{max:1,prepare:false});
const C = postgres(cloud,{max:1,prepare:false});
const q = (db:any)=>db`select table_name t, column_name c, data_type d from information_schema.columns where table_schema='public' order by 1,2`;
const mig = async (db:any)=>(await db`select name from schema_migrations order by 1`).map((r:any)=>r.name).join(",");
const [l,c] = await Promise.all([q(L),q(C)]);
const ls = new Set(l.map((r:any)=>`${r.t}.${r.c}:${r.d}`)), cs = new Set(c.map((r:any)=>`${r.t}.${r.c}:${r.d}`));
console.log("only local:", [...ls].filter(x=>!cs.has(x)));
console.log("only cloud:", [...cs].filter(x=>!ls.has(x)));
const lm = await mig(L), cm = await mig(C); console.log("migrations equal:", lm===cm, lm.split(",").length, cm.split(",").length);
const tabs = [...new Set(l.map((r:any)=>r.t))] as string[];
const out:any[]=[];
for (const t of tabs) { try { const [a]=await L.unsafe(`select count(*)::int n from "${t}"`); const [b]=await C.unsafe(`select count(*)::int n from "${t}"`); out.push([t,a.n,b.n]); } catch(e:any){ out.push([t,"err",e.message]); } }
console.table(out);
await L.end(); await C.end();
