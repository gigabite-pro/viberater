// Stanley's own MCP server as a WRITE channel into Stanley.
//
// Found Dec 6 2026: https://xapi.getstanley.ai/mcp answers 401 with a standard OAuth
// protected-resource pointer. Its authorization server metadata
// (https://xapi.getstanley.ai/.well-known/oauth-authorization-server) lists: consent page
// app.getstanley.ai/mcp/consent, PKCE S256, public clients ("none" auth), dynamic registration,
// Client ID Metadata Documents, scopes "chat" and "publish".
//
// So a creator can approve Vibe-Rater once (scope "chat" only, never "publish"), and we push
// their recap into Stanley as a chat message through one of its MCP tools. Our client id is a
// Client ID Metadata Document we host (/api/stanley/oauth/client), so nothing has to be
// registered with Stan up front. STANLEY_CLIENT_ID overrides it if CIMD is ever refused.
//
// Tokens are sealed with AES-256-GCM (key derived from HASH_PEPPER) before they hit the DB and
// never leave the server.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/http";
import { pairToken } from "@/lib/pepper";
import { publicBase } from "@/lib/stanley";

export const STANLEY_MCP = () => process.env.STANLEY_MCP_URL || "https://xapi.getstanley.ai/mcp";
const SCOPE = "chat";
const b64url = (b: Buffer) => b.toString("base64url");

// ------------------------------------------------------------------ token sealing

const sealKey = () => createHash("sha256").update(`stanley-seal|${pairToken("stanley-seal", "v1", "aes")}`).digest();
export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", sealKey(), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return b64url(Buffer.concat([iv, c.getAuthTag(), ct]));
}
export function unseal(sealed: string): string {
  const raw = Buffer.from(sealed, "base64url");
  const d = createDecipheriv("aes-256-gcm", sealKey(), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
}

// ------------------------------------------------------------------ OAuth

interface ASMeta { issuer: string; authorization_endpoint: string; token_endpoint: string }
let asCache: { at: number; meta: ASMeta } | null = null;

async function asMeta(): Promise<ASMeta> {
  if (asCache && Date.now() - asCache.at < 3600_000) return asCache.meta;
  const origin = new URL(STANLEY_MCP()).origin;
  const r = await fetch(`${origin}/.well-known/oauth-authorization-server`, { signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new HttpError(502, "stanley_unreachable");
  const meta = (await r.json()) as ASMeta;
  if (!meta.authorization_endpoint?.startsWith("https://") || !meta.token_endpoint?.startsWith("https://"))
    throw new HttpError(502, "stanley_bad_metadata");
  asCache = { at: Date.now(), meta };
  return meta;
}

export const clientMetadataUrl = () => `${publicBase()}/api/stanley/oauth/client`;
export const redirectUri = () => `${publicBase()}/api/stanley/oauth/callback`;
export const clientId = () => process.env.STANLEY_CLIENT_ID || clientMetadataUrl();

/** The Client ID Metadata Document served at clientMetadataUrl(). */
export function clientMetadata() {
  const base = publicBase();
  return {
    client_id: clientMetadataUrl(),
    client_name: "Vibe-Rater",
    client_uri: base,
    logo_uri: `${base}/favicon.ico`,
    redirect_uris: [redirectUri()],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
    scope: SCOPE,
  };
}

/** Starts the consent round trip; returns the URL to send the creator to. */
export async function startStanleyOAuth(creatorId: string, returnTo: string | null): Promise<string> {
  const meta = await asMeta();
  const verifier = b64url(randomBytes(32));
  const state = b64url(randomBytes(18));
  const safeReturn = returnTo && returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : null;
  await sql`delete from stanley_oauth where created_at < now() - interval '15 minutes'`;
  await sql`insert into stanley_oauth (state, creator_id, verifier, return_to) values (${state}, ${creatorId}, ${verifier}, ${safeReturn})`;
  const u = new URL(meta.authorization_endpoint);
  u.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId(),
    redirect_uri: redirectUri(),
    scope: SCOPE,
    state,
    code_challenge: b64url(createHash("sha256").update(verifier).digest()),
    code_challenge_method: "S256",
    resource: STANLEY_MCP(),
  }).toString();
  return u.toString();
}

interface TokenReply { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string }

async function tokenRequest(form: Record<string, string>): Promise<TokenReply> {
  const meta = await asMeta();
  const r = await fetch(meta.token_endpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({ client_id: clientId(), resource: STANLEY_MCP(), ...form }).toString(),
    signal: AbortSignal.timeout(15_000),
  });
  const j = (await r.json().catch(() => ({}))) as TokenReply;
  if (!r.ok || !j.access_token) throw new HttpError(502, `stanley_token_${(j.error ?? r.status).toString().replace(/[^a-z0-9_]/gi, "").slice(0, 30)}`);
  return j;
}

async function storeTokens(creatorId: string, t: TokenReply, keepRefresh?: string | null) {
  const exp = t.expires_in ? new Date(Date.now() + t.expires_in * 1000) : null;
  const refresh = t.refresh_token ? seal(t.refresh_token) : (keepRefresh ?? null);
  await sql`
    insert into stanley_links (creator_id, mcp_token, mcp_refresh, mcp_expires_at, mcp_scope, mcp_connected_at)
    values (${creatorId}, ${seal(t.access_token!)}, ${refresh}, ${exp}, ${t.scope ?? SCOPE}, now())
    on conflict (creator_id) do update
      set mcp_token = excluded.mcp_token, mcp_refresh = excluded.mcp_refresh, mcp_expires_at = excluded.mcp_expires_at,
          mcp_scope = excluded.mcp_scope,
          mcp_connected_at = coalesce(stanley_links.mcp_connected_at, excluded.mcp_connected_at), updated_at = now()`;
}

/** Callback: checks state (+ iss), swaps the code for tokens, lists Stanley's tools. */
export async function finishStanleyOAuth(state: string, code: string, iss: string | null): Promise<{ creatorId: string; returnTo: string | null }> {
  const [row] = await sql<{ creator_id: string; verifier: string; return_to: string | null }[]>`
    delete from stanley_oauth where state = ${state} and created_at > now() - interval '15 minutes'
    returning creator_id, verifier, return_to`;
  if (!row) throw new HttpError(400, "bad_state");
  const meta = await asMeta();
  if (iss && iss !== meta.issuer) throw new HttpError(400, "bad_issuer");
  const t = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri(), code_verifier: row.verifier });
  await sql`update stanley_links set mcp_connected_at = null where creator_id = ${row.creator_id}`; // fresh connect time
  await storeTokens(row.creator_id, t);
  try {
    const tools = await stanleyTools(row.creator_id);
    await sql`update stanley_links set mcp_tools = ${tools.map((x) => x.name)} where creator_id = ${row.creator_id}`;
  } catch (e) {
    console.warn(`stanley tools/list after connect failed: ${(e as Error).message.slice(0, 60)}`);
  }
  return { creatorId: row.creator_id, returnTo: row.return_to };
}

export async function disconnectStanleyMcp(creatorId: string) {
  await sql`update stanley_links set mcp_token = null, mcp_refresh = null, mcp_expires_at = null, mcp_tools = null,
                   mcp_connected_at = null, updated_at = now() where creator_id = ${creatorId}`;
}

async function accessToken(creatorId: string): Promise<string | null> {
  const [r] = await sql<{ mcp_token: string | null; mcp_refresh: string | null; mcp_expires_at: Date | null }[]>`
    select mcp_token, mcp_refresh, mcp_expires_at from stanley_links where creator_id = ${creatorId}`;
  if (!r?.mcp_token) return null;
  if (r.mcp_expires_at && r.mcp_expires_at.getTime() < Date.now() + 60_000 && r.mcp_refresh) {
    const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: unseal(r.mcp_refresh) });
    await storeTokens(creatorId, t, r.mcp_refresh);
    return t.access_token!;
  }
  return unseal(r.mcp_token);
}

// ------------------------------------------------------------------ MCP (Streamable HTTP, JSON-RPC)

export interface McpTool { name: string; description?: string; inputSchema?: { properties?: Record<string, { type?: string }>; required?: string[] } }

class Mcp {
  private session: string | null = null;
  private proto = "2025-06-18";
  private n = 0;
  constructor(private token: string) {}

  private async post(msg: Record<string, unknown>, timeoutMs = 20_000): Promise<Record<string, unknown> | null> {
    const headers: Record<string, string> = {
      authorization: `Bearer ${this.token}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    };
    if (this.session) headers["mcp-session-id"] = this.session;
    if (msg.method !== "initialize") headers["mcp-protocol-version"] = this.proto;
    const r = await fetch(STANLEY_MCP(), { method: "POST", headers, body: JSON.stringify(msg), signal: AbortSignal.timeout(timeoutMs) });
    if (r.status === 401 || r.status === 403) throw new HttpError(401, "stanley_auth");
    if (!r.ok && r.status !== 202) throw new HttpError(502, `stanley_mcp_${r.status}`);
    this.session = r.headers.get("mcp-session-id") ?? this.session;
    if (!("id" in msg) || r.status === 202) return null;
    const text = await r.text();
    const msgs = (r.headers.get("content-type") ?? "").includes("text/event-stream")
      ? text.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).filter(Boolean)
      : [text];
    for (const m of msgs) {
      try {
        const j = JSON.parse(m) as Record<string, unknown>;
        if (j.id === msg.id) {
          if (j.error) throw new HttpError(502, "stanley_mcp_error");
          return (j.result as Record<string, unknown>) ?? {};
        }
      } catch (e) {
        if (e instanceof HttpError) throw e;
      }
    }
    throw new HttpError(502, "stanley_mcp_no_reply");
  }

  async init() {
    const res = await this.post({
      jsonrpc: "2.0", id: ++this.n, method: "initialize",
      params: { protocolVersion: this.proto, capabilities: {}, clientInfo: { name: "vibe-rater", version: "1.0.0" } },
    });
    if (typeof res?.protocolVersion === "string") this.proto = res.protocolVersion;
    await this.post({ jsonrpc: "2.0", method: "notifications/initialized" });
  }
  async tools(): Promise<McpTool[]> {
    const res = await this.post({ jsonrpc: "2.0", id: ++this.n, method: "tools/list", params: {} });
    return (res?.tools as McpTool[]) ?? [];
  }
  async call(name: string, args: Record<string, unknown>) {
    return this.post({ jsonrpc: "2.0", id: ++this.n, method: "tools/call", params: { name, arguments: args } }, 55_000);
  }
}

async function client(creatorId: string): Promise<Mcp> {
  const token = await accessToken(creatorId);
  if (!token) throw new HttpError(409, "stanley_not_connected");
  const c = new Mcp(token);
  await c.init();
  return c;
}

export async function stanleyTools(creatorId: string): Promise<McpTool[]> {
  return (await client(creatorId)).tools();
}

const NEVER = /publish|post|schedule|delete|remove|tweet|send_to_x|approve/i;
const PREFER = [/brain|memory|remember|note|knowledge|context|source|idea/i, /chat|message|ask|send|talk/i];
const TEXT_ARG = /^(message|text|content|prompt|query|input|body|note|idea)$/i;

/** Picks the tool that hands Stanley a message (never one that publishes), and its text argument. */
export function pickTool(tools: McpTool[]): { name: string; arg: string } | null {
  for (const re of PREFER) {
    for (const t of tools) {
      if (NEVER.test(t.name) || !re.test(`${t.name} ${t.description ?? ""}`)) continue;
      const props = t.inputSchema?.properties ?? {};
      const strings = Object.keys(props).filter((k) => !props[k]?.type || props[k]?.type === "string");
      const arg = strings.find((k) => TEXT_ARG.test(k)) ?? (t.inputSchema?.required ?? []).find((k) => strings.includes(k)) ?? strings[0];
      if (arg) return { name: t.name, arg };
    }
  }
  return null;
}

/** Sends `text` into Stanley through its MCP; returns Stanley's reply text, if any. */
export async function pushToStanleyMcp(creatorId: string, text: string): Promise<{ tool: string; reply: string | null }> {
  const c = await client(creatorId);
  const tools = await c.tools();
  await sql`update stanley_links set mcp_tools = ${tools.map((t) => t.name)} where creator_id = ${creatorId}`;
  const pick = pickTool(tools);
  if (!pick) throw new HttpError(502, "stanley_no_chat_tool");
  const res = await c.call(pick.name, { [pick.arg]: text });
  const content = (res?.content as { type: string; text?: string }[] | undefined) ?? [];
  const reply = content.filter((x) => x.type === "text" && x.text).map((x) => x.text).join("\n").slice(0, 2000) || null;
  if (res?.isError) throw new HttpError(502, "stanley_tool_error");
  return { tool: pick.name, reply };
}
