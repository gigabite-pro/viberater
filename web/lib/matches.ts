import { vibeScore, type IntroState, type SecondDegreeMatch } from "@viberater/shared";
import { sql, type UserRow } from "./db";
import { firstName } from "./http";
import { photoEdges } from "./photos";
import { vibeUserCount } from "./stats";

/** Candidates second_degree() fully scores (the API shows the top 25). */
const SECOND_DEGREE_LIMIT = 400;
/** /api/graph lists at most this many friends (most recent first). */
const FRIENDS_LIMIT = 500;

interface SecondDegreeRow {
  target_id: string;
  target_name: string;
  bridge_id: string;
  bridge_name: string;
  bridge_edge_at: Date;
  similarity: number;
  target_confidence: number;
  shared_idx: number[];
  shared_hashes: string[];
  shared_tags: string[];
}

// The candidate scan is the expensive part of /api/graph (a fan of an 18k-fan creator scans
// all 18k every poll), and the app polls every few seconds. Keep each user's candidate rows
// for a few seconds; intro states, photos and scores below are always fresh. Dropped right
// away when this user's own connections or profile change (dropSecondDegree).
const ROWS_TTL_MS = 10_000;
const gm = globalThis as unknown as { vrSecond?: Map<string, { at: number; rows: Promise<SecondDegreeRow[]> }> };
const rowsCache = (gm.vrSecond ??= new Map());

function secondDegreeRows(userId: string): Promise<SecondDegreeRow[]> {
  const hit = rowsCache.get(userId);
  if (hit && Date.now() - hit.at < ROWS_TTL_MS) return hit.rows;
  if (rowsCache.size > 20_000) rowsCache.clear();
  const rows = sql<SecondDegreeRow[]>`select * from second_degree(${userId}, ${SECOND_DEGREE_LIMIT})`;
  const entry = { at: Date.now(), rows };
  rowsCache.set(userId, entry);
  rows.catch(() => {
    if (rowsCache.get(userId) === entry) rowsCache.delete(userId);
  });
  return rows;
}

/** Call when these users' connections or vibe changed (bump, connect, profile upload). */
export function dropSecondDegree(...userIds: (string | null | undefined)[]) {
  for (const id of userIds) if (id) rowsCache.delete(id);
}

/** Blurred 2nd-degree matches for `me`, one per target, strongest bridge first. */
export async function secondDegree(me: UserRow): Promise<SecondDegreeMatch[]> {
  const rows = await secondDegreeRows(me.id);
  if (rows.length === 0) return [];

  const allShared = [...new Set(rows.flatMap((r) => r.shared_hashes))];
  const [counts, total, intros, photos] = await Promise.all([
    allShared.length
      ? sql<{ hash: string; n: string }[]>`select * from hash_counts(${allShared})`
      : Promise.resolve([] as { hash: string; n: string }[]),
    vibeUserCount(),
    sql<{ target: string; state: IntroState }[]>`
      select distinct on (target) target, state from intros
       where requester = ${me.id} order by target, created_at desc`,
    photoEdges(me.id),
  ]);
  const countByHash = new Map(counts.map((c) => [c.hash, Number(c.n)]));
  const introByTarget = new Map(intros.map((i) => [i.target, i.state]));

  // Group by target; the strongest bridge is one I have a bump photo with ("warm"),
  // then the most recent connection to me.
  const byTarget = new Map<string, SecondDegreeRow[]>();
  for (const r of rows) {
    const group = byTarget.get(r.target_id);
    if (group) group.push(r);
    else byTarget.set(r.target_id, [r]);
  }

  const matches: SecondDegreeMatch[] = [];
  for (const [targetId, group] of byTarget) {
    group.sort(
      (a, b) =>
        Number(photos.has(b.bridge_id)) - Number(photos.has(a.bridge_id)) ||
        b.bridge_edge_at.getTime() - a.bridge_edge_at.getTime(),
    );
    const best = group[0];
    const { score } = vibeScore({
      similarity: Number(best.similarity),
      confidence: Math.min(me.confidence, best.target_confidence),
      sharedHashCounts: best.shared_hashes.map((h) => countByHash.get(h) ?? 1),
      totalUsers: total,
    });
    const introState = introByTarget.get(targetId) ?? null;
    const unblurred = introState === "APPROVED" || introState === "INTRO_SENT";
    matches.push({
      targetId,
      targetName: unblurred ? firstName(best.target_name) : null,
      bridgeId: best.bridge_id,
      bridgeName: firstName(best.bridge_name),
      score,
      sharedIdx: best.shared_idx,
      sharedInterests: best.shared_tags,
      otherMutuals: group.length - 1,
      warm: photos.has(best.bridge_id),
      introState,
    });
  }
  // Warm intros float up (the score shown stays honest).
  const rank = (m: SecondDegreeMatch) => m.score + (m.warm ? 15 : 0);
  return matches.sort((a, b) => rank(b) - rank(a));
}

export interface FriendWithVibe {
  id: string;
  name: string;
  username: string;
  source: string;
  created_at: Date;
  /** Vibe score with me (same formula as matches); null if either side has no vibe yet. */
  score: number | null;
  sharedIdx: number[];
  sharedInterests: string[];
}

/** 1st-degree friends, each with my vibe score against them. */
export async function friendsOf(me: UserRow): Promise<FriendWithVibe[]> {
  const rows = await sql<{
    id: string; name: string; username: string; source: string; created_at: Date;
    has_vibe: boolean; confidence: number; similarity: number | null;
    shared_idx: number[]; shared_hashes: string[]; shared_tags: string[];
  }[]>`
    with mine as (select u.*, (select c from centroid where id = 1) as c from users u where u.id = ${me.id})
    select f.id, f.name, f.username, e.source, e.created_at,
           (f.vibe is not null) as has_vibe, f.confidence,
           case when mine.vibe is null or f.vibe is null then null
                else 1 - ((mine.vibe - mine.c) <=> (f.vibe - mine.c)) end as similarity,
           array(select array_position(mine.entity_hashes, h) - 1 from unnest(mine.entity_hashes) h
                  where h = any(f.entity_hashes)) as shared_idx,
           array(select h from unnest(mine.entity_hashes) h where h = any(f.entity_hashes)) as shared_hashes,
           array(select t from unnest(mine.tags) t where t = any(f.tags)) as shared_tags
      from edges e
      join mine on true
      join users f on f.id = case when e.a = ${me.id} then e.b else e.a end
     where e.a = ${me.id} or e.b = ${me.id}
     order by e.created_at desc
     limit ${FRIENDS_LIMIT}`;

  const allShared = [...new Set(rows.flatMap((r) => r.shared_hashes))];
  const [counts, total] = await Promise.all([
    allShared.length
      ? sql<{ hash: string; n: string }[]>`select * from hash_counts(${allShared})`
      : Promise.resolve([] as { hash: string; n: string }[]),
    vibeUserCount(),
  ]);
  const countByHash = new Map(counts.map((c) => [c.hash, Number(c.n)]));

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    username: r.username,
    source: r.source,
    created_at: r.created_at,
    score:
      r.similarity === null
        ? null
        : vibeScore({
            similarity: Number(r.similarity),
            confidence: Math.min(me.confidence, r.confidence),
            sharedHashCounts: r.shared_hashes.map((h) => countByHash.get(h) ?? 1),
            totalUsers: total,
          }).score,
    sharedIdx: r.shared_idx,
    sharedInterests: r.shared_tags,
  }));
}
