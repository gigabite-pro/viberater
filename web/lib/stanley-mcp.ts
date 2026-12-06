// Remote MCP server (Streamable HTTP, stateless, JSON responses) over lib/stanley.ts, so Stanley
// ("Stanley MCP"), Claude, ChatGPT or any MCP client can pull a creator's audience vibes.
// Mounted at /api/mcp (key in `Authorization: Bearer vrk_…`) and /api/mcp/<vrk_key> for clients
// that only take a URL. Read-only tools; aggregates only (see lib/stanley.ts privacy rules).
import {
  audienceVibes,
  contentIdeas,
  creatorForKey,
  keyFromHeaders,
  rateLimited,
  stanleyBriefing,
  vibesForPrompt,
} from "@/lib/stanley";

const SUPPORTED = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const SERVER_INFO = { name: "vibe-rater-audience", title: "Vibe-Rater audience vibes", version: "1.0.0" };
const BRIEFING_URI = "vibe-rater://audience/briefing";

const INSTRUCTIONS =
  "Vibe-Rater knows what this Stan creator's fans are into (interest shares from their Spotify/YouTube " +
  "vibes, surprising overlaps, what new fans are into, and IRL event engagement). All numbers are " +
  "aggregates; no individual fan is ever available. Call get_audience_vibes before suggesting content, " +
  "captions, products or events, and cite the numbers. get_content_ideas returns ready ideas to build on.";

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const TOOLS = [
  {
    name: "get_audience_vibes",
    title: "Get audience vibes",
    description:
      "What the creator's fans are into: fan count and growth, top interests with share of fans vs all users, " +
      "surprising over-represented interests, what the newest fans are into, and IRL event engagement " +
      "(tickets, check-ins, bump photos, perk unlocks). Aggregates only.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "Get audience vibes", ...readOnly },
  },
  {
    name: "get_content_ideas",
    title: "Get content ideas",
    description:
      "About 5 concrete content ideas (format, hook, why with the supporting number, which audience slice it " +
      "targets, how it ties back to the Stan store) plus 3 product ideas to sell on Stan. Cached 10 minutes.",
    inputSchema: {
      type: "object",
      properties: { fresh: { type: "boolean", description: "Regenerate instead of using the 10-minute cache." } },
      additionalProperties: false,
    },
    annotations: { title: "Get content ideas", ...readOnly, idempotentHint: false },
  },
  {
    name: "get_stanley_briefing",
    title: "Get audience briefing",
    description: "A plain-text briefing of the audience and ideas, ready to save as knowledge or paste into a chat.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { title: "Get audience briefing", ...readOnly },
  },
];

interface RpcMessage {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}
type RpcReply = { jsonrpc: "2.0"; id: string | number | null; result?: unknown; error?: { code: number; message: string } };

const ok = (id: RpcMessage["id"], result: unknown): RpcReply => ({ jsonrpc: "2.0", id: id ?? null, result });
const fail = (id: RpcMessage["id"], code: number, message: string): RpcReply => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

function toolText(text: string, structured?: unknown, isError = false) {
  return { content: [{ type: "text", text }], ...(structured ? { structuredContent: structured } : {}), ...(isError ? { isError } : {}) };
}

async function callTool(creatorId: string, name: string, args: Record<string, unknown>) {
  if (name === "get_audience_vibes") {
    const v = await audienceVibes(creatorId);
    if (!v) return toolText("Creator not found.", undefined, true);
    const summary = v.enoughData
      ? vibesForPrompt(v)
      : `${v.creator.name} has ${v.fans.total} fans; not enough have synced vibes yet for a breakdown.`;
    return toolText(`${summary}\n\n${v.privacy}\n\nJSON:\n${JSON.stringify(v)}`, v);
  }
  if (name === "get_content_ideas") {
    const ideas = await contentIdeas(creatorId, { fresh: args.fresh === true });
    if (!ideas) return toolText("Creator not found.", undefined, true);
    if (ideas.contentIdeas.length === 0)
      return toolText(`Not enough fans with synced vibes yet (${ideas.basedOn.withVibes}) to ground ideas.`, ideas);
    const lines = ideas.contentIdeas.map(
      (i, n) => `${n + 1}. [${i.format}] "${i.hook}" (for ${i.audience.toLowerCase()})\n   Why: ${i.why}\n   On Stan: ${i.stanTieIn}`,
    );
    const products = ideas.productIdeas.map((p) => `- ${p.name} (${p.format}, ${p.price}): ${p.why}`);
    return toolText(
      `Content ideas for ${ideas.creator.name}:\n${lines.join("\n")}` + (products.length ? `\n\nProduct ideas for Stan:\n${products.join("\n")}` : ""),
      ideas,
    );
  }
  if (name === "get_stanley_briefing") {
    const text = await stanleyBriefing(creatorId);
    return text ? toolText(text) : toolText("Creator not found.", undefined, true);
  }
  return null;
}

async function handleOne(creatorId: string, msg: RpcMessage): Promise<RpcReply | null> {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") return fail(null, -32600, "Invalid Request");
  const isRequest = msg.id !== undefined && msg.id !== null && typeof msg.method === "string";
  if (!isRequest) return null; // notifications (e.g. notifications/initialized) and client responses
  const p = msg.params ?? {};
  switch (msg.method) {
    case "initialize": {
      const asked = typeof p.protocolVersion === "string" ? p.protocolVersion : "";
      return ok(msg.id, {
        protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0],
        capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return ok(msg.id, {});
    case "tools/list":
      return ok(msg.id, { tools: TOOLS });
    case "tools/call": {
      const name = typeof p.name === "string" ? p.name : "";
      const args = (p.arguments && typeof p.arguments === "object" ? p.arguments : {}) as Record<string, unknown>;
      try {
        const result = await callTool(creatorId, name, args);
        return result ? ok(msg.id, result) : fail(msg.id, -32602, `Unknown tool: ${name}`);
      } catch {
        return ok(msg.id, toolText("Vibe-Rater couldn't read the audience right now. Try again in a minute.", undefined, true));
      }
    }
    case "resources/list":
      return ok(msg.id, {
        resources: [{ uri: BRIEFING_URI, name: "audience-briefing", title: "Audience briefing", mimeType: "text/plain", description: "The creator's audience vibes and ideas as text." }],
      });
    case "resources/templates/list":
      return ok(msg.id, { resourceTemplates: [] });
    case "resources/read": {
      if (p.uri !== BRIEFING_URI) return fail(msg.id, -32002, "Resource not found");
      const text = await stanleyBriefing(creatorId).catch(() => null);
      return text ? ok(msg.id, { contents: [{ uri: BRIEFING_URI, mimeType: "text/plain", text }] }) : fail(msg.id, -32603, "Unavailable");
    }
    case "prompts/list":
      return ok(msg.id, { prompts: [] });
    default:
      return fail(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });

export async function mcpPost(req: Request, pathKey?: string): Promise<Response> {
  const creatorId = await creatorForKey(pathKey ?? keyFromHeaders(req)).catch(() => null);
  if (!creatorId)
    return json(fail(null, -32001, "Unauthorized: use the creator's vrk_ key as a Bearer token"), 401, {
      "www-authenticate": 'Bearer realm="vibe-rater", error="invalid_token"',
    });
  if (rateLimited(creatorId)) return json(fail(null, -32003, "Too many requests"), 429, { "retry-after": "60" });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json(fail(null, -32700, "Parse error"), 400);
  }
  const batch = Array.isArray(body);
  const msgs = (batch ? body : [body]) as RpcMessage[];
  if (msgs.length === 0) return json(fail(null, -32600, "Invalid Request"), 400);
  const replies = (await Promise.all(msgs.map((m) => handleOne(creatorId, m)))).filter((r): r is RpcReply => r !== null);
  if (replies.length === 0) return new Response(null, { status: 202 });
  return json(batch ? replies : replies[0]);
}

/** No server-initiated stream: this server is stateless request/response only. */
export function mcpNoStream(): Response {
  return new Response(JSON.stringify({ error: "method_not_allowed" }), {
    status: 405,
    headers: { allow: "POST", "content-type": "application/json" },
  });
}
