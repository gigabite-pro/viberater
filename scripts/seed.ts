// Seeds ~40 realistic Toronto profiles + one creator, then prints score calibration.
//   npx tsx scripts/seed.ts            (adds seed users; skips if already seeded)
//   npx tsx scripts/seed.ts --reset    (LOCAL ONLY: wipes every table first)
// Seed phones are +1555... so they are never actually texted.
import postgres from "postgres";
import {
  INTEREST_SLUGS, centeredCosine, clientHash, dataConfidence, entityId, pepperHash,
  picksToVector, toPgVector, vibeScore, type InterestPick,
} from "@viberater/shared";

const DATABASE_URL = process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:54329/postgres";
const PEPPER = process.env.HASH_PEPPER ?? "dev-pepper-not-secret";
const sql = postgres(DATABASE_URL, { prepare: false, onnotice: () => {} });

// Deterministic PRNG so the seed graph is the same every run.
let state = 20261205;
const rand = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];

type W = InterestPick["weight"];
interface Archetype { name: string; picks: [string, W][]; entities: string[] }

const ARCHETYPES: Archetype[] = [
  { name: "queen-west-creative", picks: [["house-dance", 3], ["design-art", 3], ["fashion", 2], ["coffee", 2], ["photography", 2], ["thrifting", 1]],
    entities: ["Kaytranada", "Fred again..", "Jamie xx", "Channel Tres", "Hypebeast", "Dezeen"] },
  { name: "builder", picks: [["tech-startups", 3], ["ai-coding", 3], ["finance", 2], ["run-club", 2], ["hiphop", 1], ["science", 1]],
    entities: ["Fireship", "Lex Fridman", "Y Combinator", "Drake", "Andrej Karpathy", "Theo - t3.gg"] },
  { name: "afro-carib-scene", picks: [["afrobeats", 3], ["caribbean", 2], ["hiphop", 2], ["nightlife", 3], ["fashion", 2]],
    entities: ["Burna Boy", "Wizkid", "Tems", "Rema", "Vybz Kartel", "Popcaan"] },
  { name: "indie-bookworm", picks: [["indie-alt", 3], ["books", 3], ["film-tv", 2], ["coffee", 2], ["thrifting", 2]],
    entities: ["Phoebe Bridgers", "Mitski", "Clairo", "Jack Edwards", "Letterboxd", "boygenius"] },
  { name: "gym-and-run", picks: [["fitness", 3], ["run-club", 3], ["hiphop", 2], ["basketball", 2], ["food", 1]],
    entities: ["Drake", "Travis Scott", "Jeff Nippard", "House of Highlights", "PARTYNEXTDOOR", "Nick Bare"] },
  { name: "anime-gamer", picks: [["anime", 3], ["gaming", 3], ["kpop-jpop", 2], ["streaming", 2], ["board-games", 2]],
    entities: ["YOASOBI", "Gigguk", "Ludwig", "NewJeans", "Kenshi Yonezu", "Jacksepticeye"] },
  { name: "desi-creative", picks: [["desi", 3], ["rnb-soul", 2], ["comedy", 2], ["food", 2], ["fashion", 1]],
    entities: ["AP Dhillon", "Karan Aujla", "Diljit Dosanjh", "Lilly Singh", "Jassa Dhillon", "Zakir Khan"] },
  { name: "outdoorsy", picks: [["outdoors", 3], ["climbing", 3], ["country-folk", 2], ["travel", 2], ["photography", 2], ["cycling", 2]],
    entities: ["Noah Kahan", "Zach Bryan", "Hozier", "Magnus Midtbø", "Kraig Adams", "The Lumineers"] },
];

const LONG_TAIL = ["Daniel Caesar", "The Weeknd", "SZA", "Charli xcx", "Tame Impala", "Bad Bunny", "Kendrick Lamar",
  "Frank Ocean", "Caamp", "Nujabes", "Joji", "Sabrina Carpenter", "MKBHD", "Emma Chamberlain", "Joshua Weissman",
  "Kurzgesagt", "Veritasium", "Cleo Abram", "Babish", "Mark Rober", "NikkieTutorials", "Ali Abdaal"];

const NAMES = ["Emma Wilson", "Daniel Chen", "Jessica Lee", "Marcus Thompson", "Sofia Rossi", "Mike Davis",
  "Emily Nguyen", "Alex Carter", "Zoe Miller", "Jordan Williams", "Amy Lin", "Luke Moore", "Hannah Clark",
  "Ethan Brooks", "Chloe Tremblay", "Adam Scott", "Grace Kim", "Ben Taylor", "Lily Campbell", "Ryan Murphy",
  "Megan Hill", "Matt Garcia", "Lauren Hayes", "Tyler Johnson", "Anna White", "Josh Park", "Olivia Martin",
  "Chris Allen", "Kate Hughes", "Noah Gray", "Rachel Adams", "Nick Ross", "Jenna Ward", "Liam Wong",
  "Ashley Brown", "Sam Turner", "Ella Cooper", "Jake Bell", "Mia Reed", "David King"];

/** Fake work emails (firstname.lastname@example.com), hashed like web/lib/pepper.ts emailHash. */
export function seedEmail(name: string): string {
  return `${name.toLowerCase().replace(/[^a-z ]/g, "").trim().replace(/\s+/g, ".")}@example.com`;
}
function seedEmailHash(name: string): string {
  return pepperHash(PEPPER, `email:${seedEmail(name)}`);
}

interface SeedUser { id?: string; name: string; arche: number; picks: InterestPick[]; entities: string[]; hashes: string[] }

function buildUser(name: string, i: number): SeedUser {
  const arche = i % ARCHETYPES.length;
  const a = ARCHETYPES[arche];
  const picks = new Map<string, W>();
  for (const [slug, w] of a.picks) if (rand() > 0.15) picks.set(slug, w);
  const extra = 1 + Math.floor(rand() * 3);
  for (let k = 0; k < extra; k++) picks.set(pick(INTEREST_SLUGS), (1 + Math.floor(rand() * 2)) as W);
  const entities = [...a.entities.filter(() => rand() < 0.55), ...LONG_TAIL.filter(() => rand() < 0.12)];
  const hashes = entities.map((e) => pepperHash(PEPPER, clientHash(entityId.spotifyArtist(e.toLowerCase()))));
  return { name, arche, picks: [...picks].map(([slug, weight]) => ({ slug, weight })), entities, hashes };
}

async function main() {
  if (process.argv.includes("--reset")) {
    if (!DATABASE_URL.includes("localhost")) throw new Error("--reset is local only");
    await sql`truncate users, edges, bumps, intros, sms_log, events, lures, checkins restart identity cascade`;
    console.log("reset done");
  }
  const [{ n }] = await sql<{ n: string }[]>`select count(*) as n from users where phone like '+1555%'`;
  if (Number(n) > 0) {
    console.log(`already seeded (${n} seed users) — use --reset locally to reseed`);
    // Backfill seed emails (added with Google signup) without reseeding.
    const seeds = await sql<{ id: string; name: string }[]>`select id, name from users where phone like '+155501%' and email_hash is null`;
    for (const u of seeds) await sql`update users set email_hash = ${seedEmailHash(u.name)}, onboarded = true where id = ${u.id}`;
    if (seeds.length) console.log(`backfilled ${seeds.length} seed emails`);
  } else {
    const users = NAMES.map(buildUser);
    for (const [i, u] of users.entries()) {
      const vibe = picksToVector(u.picks);
      const tags = u.picks.filter((p) => p.weight >= 2).map((p) => p.slug);
      const [row] = await sql<{ id: string }[]>`
        insert into users (username, name, phone, email_hash, onboarded, tags, entity_hashes, vibe, confidence)
        values (${u.name.split(" ")[0].toLowerCase()}, ${u.name}, ${"+155501" + String(i).padStart(5, "0")},
                ${seedEmailHash(u.name)}, true,
                ${tags}, ${u.hashes}, ${toPgVector(vibe)}::vector, ${dataConfidence(u.picks.length)})
        returning id`;
      u.id = row.id;
    }
    // Creator with a Vibe Pass community.
    const [creator] = await sql<{ id: string }[]>`
      insert into users (username, name, phone, is_creator, tags, vibe, confidence)
      values ('maya', 'Maya Okoro', '+15550199999', true, ${["house-dance", "design-art"]},
              ${toPgVector(picksToVector([{ slug: "house-dance", weight: 3 }, { slug: "design-art", weight: 3 }, { slug: "fashion", weight: 2 }]))}::vector, 0.7)
      returning id`;

    // Friendships: 2-3 each, mostly within the same scene (clustered like real life).
    const edges = new Set<string>();
    const addEdge = (a: string, b: string, source = "seed") => {
      if (a === b) return;
      const key = [a, b].sort().join("|");
      if (edges.has(key)) return;
      edges.add(key);
      return sql`insert into edges (a, b, source) values (${a}, ${b}, ${source}) on conflict do nothing`;
    };
    for (const u of users) {
      const k = 2 + Math.floor(rand() * 2);
      for (let j = 0; j < k; j++) {
        const sameScene = rand() < 0.6;
        const pool = users.filter((o) => o !== u && (sameScene ? o.arche === u.arche : o.arche !== u.arche));
        await addEdge(u.id!, pick(pool).id!);
      }
    }
    for (const u of users.filter(() => rand() < 0.3)) await addEdge(u.id!, creator.id, "stan");
    await sql`select refresh_centroid()`;
    console.log(`seeded ${users.length} users + creator, ${edges.size} edges`);
  }

  await calibrate();
  await sql.end();
}

/** Prints the all-pairs score distribution so SCORE constants can be tuned. */
async function calibrate() {
  const rows = await sql<{ id: string; vibe: string; confidence: number; entity_hashes: string[] }[]>`
    select id, vibe::text, confidence, entity_hashes from users where vibe is not null`;
  const [{ c }] = await sql<{ c: string }[]>`select c::text from centroid`;
  const centroid = JSON.parse(c) as number[];
  const counts = new Map<string, number>();
  for (const r of rows) for (const h of r.entity_hashes) counts.set(h, (counts.get(h) ?? 0) + 1);
  const scores: number[] = [];
  const bestPerUser = new Array<number>(rows.length).fill(0);
  for (let i = 0; i < rows.length; i++) {
    for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i], b = rows[j];
      const shared = a.entity_hashes.filter((h) => b.entity_hashes.includes(h));
      const s = vibeScore({
        similarity: centeredCosine(JSON.parse(a.vibe), JSON.parse(b.vibe), centroid),
        confidence: Math.min(a.confidence, b.confidence),
        sharedHashCounts: shared.map((h) => counts.get(h) ?? 1),
        totalUsers: rows.length,
      }).score;
      scores.push(s);
      bestPerUser[i] = Math.max(bestPerUser[i], s);
      bestPerUser[j] = Math.max(bestPerUser[j], s);
    }
  }
  scores.sort((x, y) => x - y);
  bestPerUser.sort((x, y) => x - y);
  const q = (xs: number[], p: number) => xs[Math.floor(p * (xs.length - 1))];
  console.log(`all pairs (${scores.length}): p10=${q(scores, 0.1)} p50=${q(scores, 0.5)} p90=${q(scores, 0.9)} max=${q(scores, 1)}`);
  console.log(`best match per user: p10=${q(bestPerUser, 0.1)} p50=${q(bestPerUser, 0.5)} p90=${q(bestPerUser, 0.9)}`);
}

main().catch(async (e) => {
  console.error(e);
  await sql.end();
  process.exit(1);
});
