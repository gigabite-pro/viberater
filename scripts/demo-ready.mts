// Get the two-phone stage demo ready (Find My Vibe-Rater + bump) on production.
//   npx tsx scripts/demo-ready.mts            live Maya event until midnight, vaibhav + Liam + Aarav checked in
//   npx tsx scripts/demo-ready.mts --reset    …and clear Find/bump state between vaibhav and Liam/Aarav (connections
//                                             with a bump photo are kept; run before each demo)
//   npx tsx scripts/demo-ready.mts --url http://localhost:3000   against the Mac instead
// Reads DEMO_KEY from web/.env.local. Logic: web/lib/demo-ready.ts.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const envFile = fileURLToPath(new URL("../web/.env.local", import.meta.url));
const env = Object.fromEntries(
  readFileSync(envFile, "utf8")
    .split("\n")
    .filter((l) => /^[A-Z0-9_]+=/.test(l))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")];
    }),
);
const args = process.argv.slice(2);
const urlArg = args.indexOf("--url");
const base = urlArg >= 0 ? args[urlArg + 1] : "https://viberater-three.vercel.app";
const key = env.DEMO_KEY;
if (!key) throw new Error("DEMO_KEY missing from web/.env.local");

const res = await fetch(`${base}/api/dev/demo-ready`, {
  method: "POST",
  headers: { "content-type": "application/json", "x-demo-key": key },
  body: JSON.stringify({ reset: args.includes("--reset") }),
});
const out = (await res.json().catch(() => ({}))) as {
  event?: { title: string; endsAt: string; created: boolean };
  presenter?: string;
  partners?: { username: string; name: string; connected: boolean }[];
  error?: string;
};
if (!res.ok) {
  console.error(`Failed (${res.status}): ${out.error ?? "unknown error"}`);
  process.exit(1);
}
const ends = new Date(out.event!.endsAt).toLocaleTimeString("en-CA", { timeZone: "America/Toronto", hour: "numeric", minute: "2-digit" });
console.log(`✓ Event "${out.event!.title}" is live until ${ends}${out.event!.created ? " (just created)" : ""}`);
for (const p of out.partners ?? []) {
  console.log(
    p.connected
      ? `✓ ${out.presenter} + ${p.username}: checked in, already connected (kept: it has a bump photo; bumping again still works)`
      : `✓ ${out.presenter} + ${p.username}: checked in, not connected yet (next bump = brand-new match)`,
  );
}
