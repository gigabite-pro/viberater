// POST /api/mcp — remote MCP server (Streamable HTTP, stateless) for Stanley / Claude / ChatGPT.
// Auth: Authorization: Bearer vrk_… (the creator's key). Tools: get_audience_vibes,
// get_content_ideas, get_stanley_briefing. Logic in lib/stanley-mcp.ts.
import { mcpNoStream, mcpPost } from "@/lib/stanley-mcp";

export const dynamic = "force-dynamic";

export const POST = (req: Request) => mcpPost(req);
export const GET = () => mcpNoStream();
export const DELETE = () => mcpNoStream();
