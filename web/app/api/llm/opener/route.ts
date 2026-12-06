// POST /api/llm/opener — stateless. Never logs or stores the request body.
import { NextResponse } from "next/server";
import { z } from "zod";
import { templateOpenerBody } from "@viberater/shared";
import { llmAvailable, writeOpener } from "@/lib/llm";

const Body = z.object({
  requesterName: z.string().min(1).max(60),
  bridgeName: z.string().min(1).max(60),
  shared: z.array(z.string().max(100)).max(10),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const input = parsed.data;

  if (llmAvailable()) {
    try {
      const opener = await writeOpener(input);
      if (opener) return NextResponse.json({ opener, source: "model" });
    } catch {
      console.warn("llm/opener: model call failed, using template");
    }
  }
  return NextResponse.json({
    opener: templateOpenerBody(input.shared),
    source: "template",
  });
}
