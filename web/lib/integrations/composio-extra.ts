// Small Composio REST helper for the extra OAuth sources (Strava for now). Kept separate
// from lib/composio.ts on purpose (that file belongs to the core sync flow).
// Same rules: plain fetch against v3.1, errors as HttpError codes, never bodies.
import { HttpError } from "../http";
import type { OAuthSource } from "./types";

const BASE = (process.env.COMPOSIO_BASE_URL ?? "https://backend.composio.dev/api/v3.1").replace(/\/$/, "");

const CONFIG: Record<OAuthSource, { toolkit: string; authConfigEnv: string; versionEnv: string }> = {
  strava: {
    toolkit: "strava",
    authConfigEnv: "COMPOSIO_STRAVA_AUTH_CONFIG_ID",
    versionEnv: "COMPOSIO_TOOLKIT_VERSION_STRAVA",
  },
};

const apiKey = () => process.env.COMPOSIO_API_KEY || undefined;
const authConfigId = (s: OAuthSource) => process.env[CONFIG[s].authConfigEnv] || undefined;

/** False -> routes serve placeholder fixtures for this source. */
export function extraConfigured(source: OAuthSource): boolean {
  return Boolean(apiKey() && authConfigId(source));
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      method: body ? "POST" : "GET",
      headers: { "x-api-key": apiKey() ?? "", "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new HttpError(502, "composio_unreachable");
  }
  if (!res.ok) {
    console.warn(`composio-extra ${path.split("?")[0]} -> ${res.status}`); // status only
    throw new HttpError(502, res.status === 401 || res.status === 403 ? "composio_auth" : "composio_error");
  }
  return (await res.json()) as T;
}

export async function extraConnected(userId: string, source: OAuthSource): Promise<boolean> {
  if (!extraConfigured(source)) return true; // placeholder: always "connected"
  const q = new URLSearchParams({ user_ids: userId, statuses: "ACTIVE", auth_config_ids: authConfigId(source)! });
  const { items } = await call<{ items: { status: string; is_disabled?: boolean }[] }>(`/connected_accounts?${q}`);
  return items.some((a) => a.status === "ACTIVE" && !a.is_disabled);
}

export async function extraConnectLink(userId: string, source: OAuthSource, callbackUrl?: string): Promise<string> {
  const res = await call<{ redirect_url?: string }>("/connected_accounts/link", {
    auth_config_id: authConfigId(source),
    user_id: userId,
    ...(callbackUrl ? { callback_url: callbackUrl } : {}),
  });
  if (!res.redirect_url) throw new HttpError(502, "composio_no_link");
  return res.redirect_url;
}

export async function extraExecute(source: OAuthSource, slug: string, userId: string, args: Record<string, unknown>): Promise<unknown> {
  const version = process.env[CONFIG[source].versionEnv] || undefined;
  const res = await call<{ data?: unknown; successful?: boolean }>(`/tools/execute/${slug}`, {
    user_id: userId,
    arguments: args,
    ...(version ? { version } : {}),
  });
  if (!res.successful) throw new HttpError(502, "composio_tool_failed"); // `error` text dropped on purpose
  return res.data;
}

/**
 * Composio's `data` wrapping isn't documented per tool (array, {details: [...]},
 * {response_data: [...]}, JSON strings...). Find the first array whose objects pass `ok`.
 */
export function findArray(data: unknown, ok: (o: Record<string, unknown>) => boolean, depth = 0): Record<string, unknown>[] {
  if (depth > 4 || data == null) return [];
  if (typeof data === "string") {
    try {
      return findArray(JSON.parse(data), ok, depth + 1);
    } catch {
      return [];
    }
  }
  if (Array.isArray(data)) {
    const objs = data.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x));
    if (objs.length && objs.some(ok)) return objs.filter(ok);
    for (const x of data) {
      const found = findArray(x, ok, depth + 1);
      if (found.length) return found;
    }
    return [];
  }
  if (typeof data === "object") {
    for (const v of Object.values(data as Record<string, unknown>)) {
      const found = findArray(v, ok, depth + 1);
      if (found.length) return found;
    }
  }
  return [];
}

/** Absolute https URL of /api/sync/callback (bounces Composio back into the app deep link). */
export function bounceUrl(req: Request, appUrl: string | undefined): string | undefined {
  if (!appUrl) return undefined;
  const base = process.env.PUBLIC_BASE_URL?.replace(/\/$/, "") || new URL(req.url).origin;
  return `${base}/api/sync/callback?to=${encodeURIComponent(appUrl)}`;
}
