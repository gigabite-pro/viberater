// POST /api/mcp/<vrk_key> — the same MCP server for clients that only take a URL (no headers).
// The key is the creator's own (revocable via STANLEY_KEY_VERSION), never a shared secret.
import { mcpNoStream, mcpPost } from "@/lib/stanley-mcp";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return mcpPost(req, decodeURIComponent(key));
}
export const GET = () => mcpNoStream();
export const DELETE = () => mcpNoStream();
