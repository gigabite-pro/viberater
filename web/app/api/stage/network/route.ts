// GET /api/stage/network (and /api/stage/graph) — the network for the projector, built in ONE SQL statement
// (one pooled connection, one round trip). The projector uses this: on flaky venue Wi-Fi the
// 4-way parallel version kept landing on a stalled pool connection and took 15-40s.
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { firstName, handler } from "@/lib/http";

export const dynamic = "force-dynamic";

type Row = {
  nodes: { id: string; name: string; is_creator: boolean; has_vibe: boolean; tags: string[] | null }[] | null;
  edges: { a: string; b: string; source: string }[] | null;
  intros: { requester: string; target: string; score: number }[] | null;
  users: number;
  edge_count: number;
  intro_count: number;
};

// A projector can't draw 50,000 people (the full graph was a 67 MB response at that scale):
// show the creators, everyone in the most recent connections and the newest sign-ups, capped
// at MAX_NODES. Small networks (the demo) are shown whole. `stats` always counts everything.
const RECENT_EDGES = 3000;
const MAX_NODES = 2500;

export const GET = handler(async () => {
  const [row] = await sql<Row[]>`
    with recent as (select a, b, source from edges order by created_at desc limit ${RECENT_EDGES}),
    ids as (
      select id from users where is_creator
      union select a from recent
      union select b from recent
      union (select id from users order by created_at desc limit 300)
    ),
    shown as (select id from ids limit ${MAX_NODES})
    select
      (select json_agg(json_build_object('id', u.id, 'name', u.name, 'is_creator', u.is_creator,
                                         'has_vibe', u.vibe is not null, 'tags', u.tags))
         from users u join shown s on s.id = u.id) as nodes,
      (select json_agg(json_build_object('a', r.a, 'b', r.b, 'source', r.source)) from recent r
        where r.a in (select id from shown) and r.b in (select id from shown)) as edges,
      (select json_agg(json_build_object('requester', i.requester, 'target', i.target, 'score', i.score))
         from (select requester, target, score from intros where state = 'INTRO_SENT'
                order by updated_at desc limit ${RECENT_EDGES}) i
        where i.requester in (select id from shown) and i.target in (select id from shown)) as intros,
      (select count(*)::int from users) as users,
      (select count(*)::int from edges) as edge_count,
      (select count(*)::int from intros where state = 'INTRO_SENT') as intro_count`;
  return NextResponse.json({
    nodes: (row.nodes ?? []).map((n) => ({
      id: n.id,
      name: firstName(n.name),
      isCreator: n.is_creator,
      hasVibe: n.has_vibe,
      tags: (n.tags ?? []).slice(0, 3),
    })),
    links: [
      ...(row.edges ?? []).map((l) => ({ source: l.a, target: l.b, kind: l.source })),
      ...(row.intros ?? []).map((i) => ({ source: i.requester, target: i.target, kind: "intro", score: i.score })),
    ],
    stats: { users: row.users, edges: row.edge_count, intros: row.intro_count },
  });
});
