// Every event goes into the `events` table (the /stage page can poll it) and, when
// Supabase is configured, is broadcast over Realtime on "stage" and per-user topics.
import { sql } from "./db";

export type EventKind = "user_joined" | "profile" | "edge" | "unedge" | "intro_requested" | "unblur" | "declined" | "sms" | "lure" | "checkin" | "pods";

export async function emit(kind: EventKind, payload: Record<string, unknown>, userIds: string[] = []) {
  const [row] = await sql<{ id: number; created_at: Date }[]>`
    insert into events (kind, payload) values (${kind}, ${sql.json(payload as never)})
    returning id, created_at`;
  void broadcast([
    { topic: "stage", event: kind, payload: { id: row.id, ...payload } },
    ...userIds.map((u) => ({ topic: `user:${u}`, event: kind, payload: { id: row.id, ...payload } })),
  ]);
  return row.id;
}

async function broadcast(messages: { topic: string; event: string; payload: unknown }[]) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return;
  try {
    await fetch(`${url}/realtime/v1/api/broadcast`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messages }),
    });
  } catch {
    console.warn("realtime broadcast failed");
  }
}
