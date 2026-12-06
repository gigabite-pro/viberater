// GET /api/stage/network (and /api/stage/graph) — the network for the projector, built in ONE SQL statement
// (one pooled connection, one round trip). The projector uses this: on flaky venue Wi-Fi the
// 4-way parallel version kept landing on a stalled pool connection and took 15-40s.
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { firstName, handler } from "@/lib/http";
import { stagePhotoUrl } from "../photo-url";

export const dynamic = "force-dynamic";

type Row = {
  nodes: { id: string; name: string; is_creator: boolean; has_vibe: boolean; tags: string[] | null }[] | null;
  edges: { a: string; b: string; source: string; photo_v: number; photo_at: string | null; photo_key: string | null }[] | null;
  intros: { requester: string; target: string; score: number }[] | null;
  users: number;
  edge_count: number;
  intro_count: number;
};

// A projector can't draw 50,000 people (the full graph was a 67 MB response at that scale):
// show the creators, everyone in the most recent connections and the newest sign-ups, capped
// at MAX_NODES. Small networks (the demo) are shown whole.
// People with `stage_hidden` (seed people, Devpost placeholders until a bump photo reveals them;
// migration 0020) are left out with their edges and intros, and `stats` counts only what's
// visible so the counters match the picture. Creators are always shown.
const RECENT_EDGES = 3000;
const MAX_NODES = 2500;

// The column arrives with migration 0020; until a database has it, show everyone.
let hiddenCol: { has: boolean; at: number } | null = null;
async function hasStageHidden(): Promise<boolean> {
  if (hiddenCol && (hiddenCol.has || Date.now() - hiddenCol.at < 60_000)) return hiddenCol.has;
  const [r] = await sql<{ n: number }[]>`
    select count(*)::int as n from information_schema.columns
     where table_schema = current_schema() and table_name = 'users' and column_name = 'stage_hidden'`;
  hiddenCol = { has: r.n > 0, at: Date.now() };
  return hiddenCol.has;
}

export const GET = handler(async () => {
  const visible = (await hasStageHidden()) ? sql`(u.is_creator or not u.stage_hidden)` : sql`true`;
  const [row] = await sql<Row[]>`
    with vis as (select u.id, u.is_creator, u.created_at from users u where ${visible}),
    vedges as (select e.a, e.b, e.source, e.created_at, e.photo_v, e.photo_at, e.photo_key from edges e
                where e.a in (select id from vis) and e.b in (select id from vis)),
    vintros as (select i.requester, i.target, i.score, i.updated_at from intros i
                 where i.state = 'INTRO_SENT'
                   and i.requester in (select id from vis) and i.target in (select id from vis)),
    recent as (select a, b, source, photo_v, photo_at, photo_key from vedges
                order by greatest(created_at, coalesce(photo_at, created_at)) desc limit ${RECENT_EDGES}),
    ids as (
      select id from vis where is_creator
      union select a from recent
      union select b from recent
      union (select id from vis order by created_at desc limit 300)
    ),
    shown as (select id from ids limit ${MAX_NODES})
    select
      (select json_agg(json_build_object('id', u.id, 'name', u.name, 'is_creator', u.is_creator,
                                         'has_vibe', u.vibe is not null, 'tags', u.tags))
         from users u join shown s on s.id = u.id) as nodes,
      (select json_agg(json_build_object('a', r.a, 'b', r.b, 'source', r.source,
                                         'photo_v', r.photo_v, 'photo_at', r.photo_at,
                                         'photo_key', r.photo_key)) from recent r
        where r.a in (select id from shown) and r.b in (select id from shown)) as edges,
      (select json_agg(json_build_object('requester', i.requester, 'target', i.target, 'score', i.score))
         from (select requester, target, score from vintros order by updated_at desc limit ${RECENT_EDGES}) i
        where i.requester in (select id from shown) and i.target in (select id from shown)) as intros,
      (select count(*)::int from vis) as users,
      (select count(*)::int from vedges) as edge_count,
      (select count(*)::int from vintros) as intro_count`;
  const edgeLinks = await Promise.all(
    (row.edges ?? []).map(async (l) =>
      l.photo_v > 0
        ? {
            source: l.a,
            target: l.b,
            kind: "photo",
            photo: await stagePhotoUrl(l.a, l.b, l.photo_v, l.photo_key),
            photoId: `${l.a}_${l.b}_${l.photo_v}`,
            photoAt: l.photo_at,
          }
        : { source: l.a, target: l.b, kind: l.source },
    ),
  );
  return NextResponse.json({
    nodes: (row.nodes ?? []).map((n) => ({
      id: n.id,
      name: firstName(n.name) || "Someone",
      isCreator: n.is_creator,
      hasVibe: n.has_vibe,
      tags: (n.tags ?? []).slice(0, 3),
    })),
    links: [
      // A connection with a bump photo is drawn as a photo link, and the projector shows the picture.
      ...edgeLinks,
      ...(row.intros ?? []).map((i) => ({ source: i.requester, target: i.target, kind: "intro", score: i.score })),
    ],
    stats: { users: row.users, edges: row.edge_count, intros: row.intro_count },
  });
});
