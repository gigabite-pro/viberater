import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import type { z } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

/** Wraps a route handler: HttpError -> JSON error, anything else -> 500 without details. */
// A pooled DB connection that died under us (venue Wi-Fi). Safe to retry a read once: the
// DB watchdog (lib/db.ts) has usually swapped in a fresh pool by then.
const DEAD_CONNECTION = /CONNECTION_DESTROYED|CONNECTION_CLOSED|CONNECTION_ENDED|CONNECT_TIMEOUT|ECONNRESET|EPIPE|ETIMEDOUT/i;

export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      try {
        return await fn(...args);
      } catch (err) {
        const req = args[0];
        const isRead = req instanceof Request && (req.method === "GET" || req.method === "HEAD");
        if (!isRead || !(err instanceof Error) || !DEAD_CONNECTION.test(err.message)) throw err;
        await new Promise((r) => setTimeout(r, 300));
        return await fn(...args);
      }
    } catch (err) {
      if (err instanceof HttpError) {
        return NextResponse.json({ error: err.code }, { status: err.status });
      }
      const message = err instanceof Error ? err.message : "unknown";
      console.error("route error:", message);
      // Local dev only: say what broke (never on Vercel).
      const detail = process.env.NODE_ENV !== "production" && !process.env.VERCEL ? message.slice(0, 300) : undefined;
      return NextResponse.json({ error: "server_error", detail }, { status: 500 });
    }
  };
}

/**
 * JSON for endpoints the app polls every few seconds (/api/graph, /api/events). Adds a content
 * ETag so a client that revalidates (iOS's URL cache does this on its own) gets an empty 304
 * when nothing changed. Responses are per user: private, keyed on the device secret header.
 */
export function pollJson(req: Request, body: unknown): Response {
  const json = JSON.stringify(body);
  const etag = `W/"${createHash("sha1").update(json).digest("base64url").slice(0, 22)}"`;
  const headers = { ETag: etag, "Cache-Control": "private, no-cache", Vary: "x-vr-secret" };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(json, { status: 200, headers: { ...headers, "Content-Type": "application/json" } });
}

export async function parseBody<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, "bad_request");
  return parsed.data;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}
