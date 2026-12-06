// Creates (or refreshes) the demo friend "Sarah" (username `sarah`), with a vibe built
// here on the server, and connects Sarah to a few seed users so connecting with Sarah
// from a phone ("Connect by code": sarah) shows real 2nd-degree matches.
//   npx tsx scripts/dummy.ts
// Sarah's phone is a fake +1555 number, so it's never texted. To play Sarah as a vouching
// bridge, reply as Sarah with:  curl -X POST localhost:3000/api/dev/reply -d '{"from":"+15550177777","body":"YES"}'
import postgres from "postgres";
import {
  artistKey, clientHash, dataConfidence, entityId, pepperHash, picksToVector, toPgVector, type InterestPick,
} from "@viberater/shared";

const DATABASE_URL = process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:54329/postgres";
const PEPPER = process.env.HASH_PEPPER ?? "dev-pepper-not-secret";
const sql = postgres(DATABASE_URL, { prepare: false, onnotice: () => {} });

const SARAH = {
  username: "sarah",
  name: "Sarah",
  phone: "+15550177777",
  ig: "sarah.vibes",
  picks: [
    { slug: "live-music", weight: 3 },
    { slug: "house-dance", weight: 3 },
    { slug: "techno-rave", weight: 2 },
    { slug: "nightlife", weight: 2 },
    { slug: "ai-coding", weight: 2 },
    { slug: "tech-startups", weight: 2 },
    { slug: "food", weight: 2 },
    { slug: "coffee", weight: 2 },
    { slug: "science", weight: 1 },
    { slug: "fitness", weight: 1 },
    { slug: "run-club", weight: 2 },
    { slug: "film-tv", weight: 2 },
  ] as InterestPick[],
  // Popular artists + YouTube creators (hashed exactly like the phone does).
  artists: ["Kaytranada", "Fred again..", "Jamie xx", "Channel Tres", "Daniel Caesar", "Tems"],
  channels: [
    { id: "UCsBjURrPoezykLs9EqgamOA", name: "Fireship" },
    { id: "UCBJycsmduvYEL83R_U4JriQ", name: "Marques Brownlee" },
    { id: "UCHnyfMqiRRG1u-2MsSQLbXA", name: "Veritasium" },
  ],
  // Overlaps with the SIMULATED sources on the demo account (app/src/lib/demo-sources.ts).
  extraItems: ["strava:club:sim-parkdale-roadrunners", "film:tmdb:666277", "film:tmdb:965150"],
  friends: ["emma", "hannah", "ben", "daniel", "chris", "jordan"],
};

async function main() {
  const items = [
    ...SARAH.artists.map((n) => entityId.spotifyArtist(artistKey(n))),
    ...SARAH.channels.map((c) => entityId.youtubeChannel(c.id)),
    ...SARAH.extraItems,
  ];
  const hashes = items.map((id) => pepperHash(PEPPER, clientHash(id)));
  const vibe = picksToVector(SARAH.picks);
  const tags = SARAH.picks.filter((p) => p.weight >= 2).map((p) => p.slug);

  const [friend] = await sql<{ id: string }[]>`
    insert into users (username, name, phone, ig, discoverable, onboarded, tags, entity_hashes, vibe, confidence)
    values (${SARAH.username}, ${SARAH.name}, ${SARAH.phone}, ${SARAH.ig}, true, true, ${tags}, ${hashes},
            ${toPgVector(vibe)}::vector, ${dataConfidence(SARAH.picks.length)})
    on conflict (username) do update set
      name = excluded.name, phone = excluded.phone, ig = excluded.ig, onboarded = true,
      tags = excluded.tags, entity_hashes = excluded.entity_hashes, vibe = excluded.vibe,
      confidence = excluded.confidence, updated_at = now()
    returning id`;

  let linked = 0;
  for (const u of SARAH.friends) {
    const [f] = await sql<{ id: string }[]>`select id from users where username = ${u}`;
    if (!f) continue;
    const r = await sql`insert into edges (a, b, source) values (${friend.id}, ${f.id}, 'seed') on conflict do nothing returning a`;
    linked += r.length;
  }
  // A STRANGER at events who shares a few things with the demo account too (the
  // "someone here shares your vibe on Perfect Days" moment): seed Liam gets 3 simulated items.
  const liamItems = ["film:tmdb:976893", "film:tmdb:693134", "strava:club:sim-toronto-run-collective"]
    .map((id) => pepperHash(PEPPER, clientHash(id)));
  await sql`update users set entity_hashes = array(select distinct unnest(entity_hashes || ${liamItems}::text[]))
             where username = 'liam'`;
  await sql`select refresh_centroid()`;
  const [{ n }] = await sql<{ n: string }[]>`
    select count(*) as n from edges where a = ${friend.id} or b = ${friend.id}`;
  console.log(`Sarah ready (code: sarah) | tags: ${tags.join(", ")} | ${hashes.length} hashed items | friends: ${n} (+${linked} new)`);
  await sql.end();
}

main().catch(async (e) => {
  console.error(e);
  await sql.end();
  process.exit(1);
});
