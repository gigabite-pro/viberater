// Vibe Pods. The creator taps "Pod time!": everyone checked in to the event is grouped into
// pods of ~4 by vibe (strangers preferred over people who are already connected), each pod
// gets a colour, and every phone in a pod flashes that colour so members can spot each other
// across the room. A new round replaces the last one; a round stays "active" for 30 minutes.
import { interestLabel, isInterestSlug } from "@viberater/shared";
import { avatarInfo, avatarUrl } from "./avatar";
import { sql, type UserRow } from "./db";
import { firstName, HttpError } from "./http";
import { emit } from "./realtime";
import { sendSms } from "./sms";

export const POD_COLORS = [
  { key: "green", name: "Green", hex: "#2FBF71", emoji: "🟢" },
  { key: "yellow", name: "Yellow", hex: "#FFC93C", emoji: "🟡" },
  { key: "blue", name: "Blue", hex: "#3BA9FF", emoji: "🔵" },
  { key: "red", name: "Red", hex: "#FF4F1F", emoji: "🔴" },
  { key: "purple", name: "Purple", hex: "#7C5CFF", emoji: "🟣" },
  { key: "orange", name: "Orange", hex: "#FF8A00", emoji: "🟠" },
  { key: "brown", name: "Brown", hex: "#A0612B", emoji: "🟤" },
  { key: "black", name: "Black", hex: "#111111", emoji: "⚫" },
] as const;
export type PodColor = (typeof POD_COLORS)[number];
const colorOf = (key: string): PodColor => POD_COLORS.find((c) => c.key === key) ?? POD_COLORS[0];

const ACTIVE_MIN = 30;
const SIZE = 4;

interface Person { id: string; name: string; phone: string | null; real: boolean; vec: number[] | null; tags: string[] }

function parseVec(v: string | null): number[] | null {
  if (!v) return null;
  try {
    return JSON.parse(v) as number[];
  } catch {
    return null;
  }
}

/** Group everyone checked in at `lureId` into colour pods and tell them. */
export async function createPods(lureId: string) {
  const [lure] = await sql<{ id: string; title: string; creator_id: string }[]>`
    select id, title, creator_id from lures where id = ${lureId} and ends_at > now()`;
  if (!lure) throw new HttpError(404, "no_such_event");
  const rows = await sql<{ id: string; name: string; phone: string | null; vibe: string | null; tags: string[] }[]>`
    select u.id, u.name, u.phone, u.vibe::text as vibe, u.tags
      from checkins k join users u on u.id = k.user_id
     where k.lure_id = ${lureId} and u.id <> ${lure.creator_id}`;
  if (rows.length < 2) throw new HttpError(409, "not_enough_people");
  const [cent] = await sql<{ c: string | null }[]>`select c::text as c from centroid where id = 1`;
  const centroid = parseVec(cent?.c ?? null);

  // Centered, normalized vibe vectors -> cosine similarity by dot product.
  const people: Person[] = rows.map((r) => {
    let vec = parseVec(r.vibe);
    if (vec && centroid) vec = vec.map((x, i) => x - (centroid[i] ?? 0));
    if (vec) {
      const n = Math.hypot(...vec) || 1;
      vec = vec.map((x) => x / n);
    }
    return { id: r.id, name: r.name, phone: r.phone, real: Boolean(r.phone && !r.phone.startsWith("+1555")), vec, tags: r.tags ?? [] };
  });
  const friends = new Set(
    (
      await sql<{ a: string; b: string }[]>`
        select a, b from edges where a = any(${people.map((p) => p.id)}) and b = any(${people.map((p) => p.id)})`
    ).flatMap((e) => [`${e.a}|${e.b}`, `${e.b}|${e.a}`]),
  );
  const sim = (a: Person, b: Person) =>
    (a.vec && b.vec ? a.vec.reduce((s, x, i) => s + x * (b.vec![i] ?? 0), 0) : 0) - (friends.has(`${a.id}|${b.id}`) ? 0.35 : 0);

  // Greedy: real people seed pods first (so they get the best matches), then fill each pod
  // with the most similar unassigned people. Small leftovers join their best pod.
  const podCount = Math.max(1, Math.round(people.length / SIZE));
  const order = [...people].sort((a, b) => Number(b.real) - Number(a.real) || Math.random() - 0.5);
  const left = new Set(order.map((p) => p.id));
  const byId = new Map(people.map((p) => [p.id, p]));
  const pods: Person[][] = [];
  for (const seed of order) {
    if (pods.length >= podCount) break;
    if (!left.has(seed.id)) continue;
    left.delete(seed.id);
    const pod = [seed];
    while (pod.length < SIZE && left.size) {
      let best: Person | null = null;
      let bestScore = -Infinity;
      for (const id of left) {
        const p = byId.get(id)!;
        const score = pod.reduce((s, m) => s + sim(m, p), 0) / pod.length;
        if (score > bestScore) [best, bestScore] = [p, score];
      }
      if (!best) break;
      left.delete(best.id);
      pod.push(best);
    }
    pods.push(pod);
  }
  for (const id of left) {
    const p = byId.get(id)!;
    let bi = 0;
    let bs = -Infinity;
    pods.forEach((pod, i) => {
      const s = pod.reduce((acc, m) => acc + sim(m, p), 0) / pod.length - pod.length * 0.05;
      if (s > bs) [bi, bs] = [i, s];
    });
    pods[bi].push(p);
  }

  const [{ round }] = await sql<{ round: number }[]>`
    select coalesce(max(round), 0) + 1 as round from pods where lure_id = ${lureId}`;
  const out: { color: PodColor; topic: string | null; members: Person[] }[] = [];
  for (const [i, pod] of pods.entries()) {
    const color = POD_COLORS[i % POD_COLORS.length];
    // Topic: the interest most members share.
    const count = new Map<string, number>();
    for (const m of pod) for (const t of m.tags) count.set(t, (count.get(t) ?? 0) + 1);
    const top = [...count.entries()].filter(([t, n]) => n >= 2 && isInterestSlug(t)).sort((a, b) => b[1] - a[1]).slice(0, 2);
    const topic = top.length ? top.map(([t]) => interestLabel(t).toLowerCase()).join(" + ") : null;
    const [row] = await sql<{ id: string }[]>`
      insert into pods (lure_id, round, color, topic) values (${lureId}, ${round}, ${color.key}, ${topic}) returning id`;
    await sql`insert into pod_members ${sql(pod.map((m) => ({ pod_id: row.id, user_id: m.id })))}`;
    out.push({ color, topic, members: pod });
  }

  // Text the real phones (the app flashes the colour; the text gets them to open it).
  for (const pod of out) {
    for (const m of pod.members) {
      if (!m.real || !m.phone) continue;
      const others = pod.members.filter((x) => x.id !== m.id).map((x) => firstName(x.name));
      const list = others.length > 1 ? `${others.slice(0, -1).join(", ")} + ${others.at(-1)}` : others[0];
      await sendSms(
        m.phone,
        `🎨 Pod time at ${lure.title}! You're in the ${pod.color.emoji} ${pod.color.name} pod with ${list}` +
          `${pod.topic ? ` (${pod.topic})` : ""}. Open Vibe-Rater and hold up your screen to find them.`,
      ).catch(() => {});
    }
  }
  await emit("pods", {
    lureId,
    title: lure.title,
    round,
    pods: out.map((p) => ({ color: p.color.key, topic: p.topic, size: p.members.length })),
  });
  return { round, pods: out.length, people: people.length };
}

export interface MyPod {
  podId: string;
  round: number;
  event: string;
  color: PodColor;
  topic: string | null;
  members: { id: string; name: string; avatarUrl: string | null }[];
  startedAt: Date;
}

/** My pod in the latest round of any live event I'm checked in to (active for 30 min). */
export async function myPod(me: UserRow): Promise<MyPod | null> {
  const [p] = await sql<{ id: string; round: number; color: string; topic: string | null; created_at: Date; title: string; lure_id: string }[]>`
    select p.id, p.round, p.color, p.topic, p.created_at, l.title, l.id as lure_id
      from pod_members pm join pods p on p.id = pm.pod_id join lures l on l.id = p.lure_id
     where pm.user_id = ${me.id} and l.ends_at > now()
       and p.created_at > now() - make_interval(mins => ${ACTIVE_MIN})
       and p.ended_at is null
       and p.round = (select max(round) from pods p2 where p2.lure_id = p.lure_id)
     order by p.created_at desc limit 1`;
  if (!p) return null;
  const members = await sql<{ id: string; name: string }[]>`
    select u.id, u.name from pod_members pm join users u on u.id = pm.user_id
     where pm.pod_id = ${p.id} and u.id <> ${me.id} order by u.name`;
  const faces = await avatarInfo(members.map((m) => m.id));
  return {
    podId: p.id,
    round: p.round,
    event: p.title,
    color: colorOf(p.color),
    topic: p.topic,
    members: members.map((m) => ({ id: m.id, name: firstName(m.name), avatarUrl: avatarUrl(m.id, faces.get(m.id)?.v) })),
    startedAt: p.created_at,
  };
}

/** "End pod time": close the current round, so phones drop the pod screen on their next poll. */
export async function endPods(lureId: string) {
  const [lure] = await sql<{ title: string }[]>`select title from lures where id = ${lureId}`;
  if (!lure) throw new HttpError(404, "no_such_event");
  const ended = await sql`update pods set ended_at = now() where lure_id = ${lureId} and ended_at is null returning id`;
  await emit("pods", { lureId, title: lure.title, ended: true });
  return { ended: ended.length };
}
