// Cloud inference for now (CONTEXT.md section 8). Later these two functions move
// on-device (Qwen3 via llama.rn) behind the same app-side `inference` module.
// PRIVACY: never log or persist the inputs to these functions.
//
// Provider: OpenRouter when OPENROUTER_API_KEY is set (Claude via OpenRouter,
// OPENROUTER_MODEL overrides the model), else the Anthropic API (ANTHROPIC_API_KEY).
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import {
  INTERESTS,
  INTEREST_SLUGS,
  type InterestPick,
  type InterestsRequest,
  type OpenerRequest,
} from "@viberater/shared";

const ANTHROPIC_MODEL = "claude-opus-5-5";
const OPENROUTER_MODEL = () => process.env.OPENROUTER_MODEL || "anthropic/claude-opus-5.5";

export function llmAvailable(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY || process.env.ANTHROPIC_API_KEY);
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  client ??= new Anthropic({ timeout: 20_000, maxRetries: 1 });
  return client;
}

/** One schema-constrained call. Returns null on refusal / unparseable output. */
export async function structured<S extends z.ZodType>(
  schema: S,
  name: string,
  system: string,
  user: string,
  maxTokens: number,
): Promise<z.infer<S> | null> {
  if (process.env.OPENROUTER_API_KEY) {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
        "X-Title": "Vibe-Rater",
      },
      body: JSON.stringify({
        model: OPENROUTER_MODEL(),
        max_tokens: maxTokens,
        reasoning: { effort: "low" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name, strict: true, schema: z.toJSONSchema(schema) },
        },
      }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) {
      console.warn(`openrouter -> ${res.status}`); // status only, never bodies
      throw new Error("llm_failed");
    }
    const body = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
    const text = body.choices?.[0]?.message?.content;
    if (!text) return null;
    try {
      const parsed = schema.safeParse(JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  const response = await getClient().beta.messages.parse({
    model: ANTHROPIC_MODEL,
    max_tokens: maxTokens,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(schema) },
    system,
    messages: [{ role: "user", content: user }],
  });
  if (response.stop_reason === "refusal" || !response.parsed_output) return null;
  return response.parsed_output as z.infer<S>;
}

const PicksSchema = z.object({
  picks: z.array(
    z.object({
      slug: z.enum(INTEREST_SLUGS as [string, ...string[]]),
      weight: z.number().int(),
    }),
  ),
});

const INTEREST_LIST = INTERESTS.filter((i) => i.category !== "irl")
  .map((i) => `${i.slug}: ${i.label}`)
  .join("\n");

/** Maps the long tail (channels, unmapped artists) onto the fixed interest list. */
export async function extractInterests(input: InterestsRequest): Promise<InterestPick[]> {
  const artists = input.artists.slice(0, 30).map((a) =>
    a.genres?.length ? `${a.name} (${a.genres.slice(0, 3).join(", ")})` : a.name,
  );
  const channels = input.channels.slice(0, 30).map((c) => c.name);
  if (artists.length === 0 && channels.length === 0) return [];

  const out = await structured(
    PicksSchema,
    "interest_picks",
    "You map a person's listening and watching history onto a fixed interest list. " +
      "Choose 6 to 12 interests that best describe them. Weight 3 = core identity, " +
      "2 = clearly into it, 1 = a light signal. Use only slugs from the list.",
    `Interest list:\n${INTEREST_LIST}\n\n` +
      `Top artists:\n${artists.join("\n") || "(none)"}\n\n` +
      `Subscribed YouTube channels:\n${channels.join("\n") || "(none)"}`,
    2000,
  );
  if (!out) return [];
  return out.picks.map((p) => ({
    slug: p.slug,
    weight: Math.min(3, Math.max(1, p.weight)) as InterestPick["weight"],
  }));
}

const OpenerSchema = z.object({ opener: z.string() });

/** The body of the intro text. The server prepends "A, meet B." (the target is blurred here). */
export async function writeOpener(input: OpenerRequest): Promise<string | null> {
  const out = await structured(
    OpenerSchema,
    "intro_opener",
    "You write one or two sentences for a text introducing two people who were vouched " +
      'for by a mutual friend. It is sent right after the greeting "<A>, meet <B>.", so ' +
      "don't greet them and don't use any names. Under 160 characters, warm and a little " +
      "playful, no emoji, no hashtags. Mention one or two of the specific things they share " +
      "and suggest a concrete low-key next step.",
    `Mutual friend who vouched: ${input.bridgeName}\n` +
      `What they share: ${input.shared.slice(0, 6).join(", ") || "similar vibes"}`,
    1000,
  );
  return out ? out.opener.trim().slice(0, 300) : null;
}
