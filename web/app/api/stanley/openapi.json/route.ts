// GET /api/stanley/openapi.json — OpenAPI 3.1 description of the Stanley endpoints, for assistants
// that import REST tools (GPT actions, Zapier "API request", n8n, LangChain…). Public, no data.
import { NextResponse } from "next/server";
import { CONTENT_FORMATS, MIN_SLICE, publicBase } from "@/lib/stanley";

export const dynamic = "force-dynamic";

const share = { type: "number", minimum: 0, maximum: 1, description: "0..1" };
const slice = {
  type: "object",
  properties: {
    slug: { type: "string" },
    label: { type: "string" },
    category: { type: "string", enum: ["music", "content", "irl"] },
    fans: { type: "integer", minimum: MIN_SLICE },
    share,
    appWideShare: share,
    lift: { type: "number", description: "share / appWideShare" },
  },
};

export function GET(req: Request) {
  const spec = {
    openapi: "3.1.0",
    info: {
      title: "Vibe-Rater audience API for Stanley",
      version: "1.0.0",
      description:
        "What a Stan creator's fans are into (from their Spotify/YouTube vibes), as aggregates only, plus " +
        `content and product ideas grounded in those numbers. Never returns individual fans; groups under ${MIN_SLICE} fans are withheld. ` +
        "Auth: the creator's personal key (vrk_…) as a Bearer token. Also available as an MCP server at /api/mcp.",
    },
    servers: [{ url: publicBase(req) }],
    security: [{ creatorKey: [] }],
    components: {
      securitySchemes: { creatorKey: { type: "http", scheme: "bearer", description: "vrk_… key from the creator page" } },
      schemas: {
        AudienceVibes: {
          type: "object",
          properties: {
            creator: { type: "object", properties: { name: { type: "string" }, username: { type: "string" } } },
            generatedAt: { type: "string", format: "date-time" },
            privacy: { type: "string" },
            fans: {
              type: "object",
              properties: {
                total: { type: "integer" },
                withVibes: { type: "integer" },
                joinedLast7Days: { type: "integer" },
                joinedLast30Days: { type: "integer" },
                appUsers: { type: "integer" },
              },
            },
            enoughData: { type: "boolean" },
            topInterests: { type: "array", items: slice },
            surprisingOverlaps: {
              type: "array",
              items: {
                allOf: [
                  slice,
                  { type: "object", properties: { alsoInto: { type: ["object", "null"], properties: { label: { type: "string" }, share } } } },
                ],
              },
            },
            categoryMix: { type: "object", properties: { music: share, content: share, irl: share } },
            trending: {
              type: ["object", "null"],
              properties: {
                cohort: { type: "string" },
                cohortFans: { type: "integer" },
                interests: {
                  type: "array",
                  items: { type: "object", properties: { label: { type: "string" }, newFans: { type: "integer" }, newShare: share, earlierShare: share } },
                },
              },
            },
            events: {
              type: "object",
              properties: {
                total: { type: "integer" },
                totals: {
                  type: "object",
                  properties: {
                    tickets: { type: "integer" },
                    checkIns: { type: "integer" },
                    uniqueAttendees: { type: "integer" },
                    bumpPhotos: { type: "integer" },
                    perkUnlocks: { type: "integer" },
                  },
                },
                attendeeTopInterests: { type: "array", items: { type: "object", properties: { label: { type: "string" }, share } } },
                recent: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      title: { type: "string" },
                      status: { type: "string", enum: ["upcoming", "live", "ended"] },
                      startsAt: { type: "string", format: "date-time" },
                      place: { type: ["string", "null"] },
                      tickets: { type: "integer" },
                      checkIns: { type: "integer" },
                      bumpPhotos: { type: "integer" },
                      perkUnlocks: { type: "integer" },
                      podRounds: { type: "integer" },
                      perk: { type: ["string", "null"] },
                    },
                  },
                },
              },
            },
          },
        },
        ContentIdeas: {
          type: "object",
          properties: {
            creator: { type: "object", properties: { name: { type: "string" }, username: { type: "string" } } },
            generatedAt: { type: "string", format: "date-time" },
            ideasFrom: { type: "string", enum: ["llm", "template"] },
            contentIdeas: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  format: { type: "string", enum: [...CONTENT_FORMATS] },
                  hook: { type: "string" },
                  why: { type: "string" },
                  audience: { type: "string" },
                  audienceShare: { type: ["number", "null"] },
                  stanTieIn: { type: "string" },
                },
              },
            },
            productIdeas: {
              type: "array",
              items: {
                type: "object",
                properties: { name: { type: "string" }, format: { type: "string" }, price: { type: "string" }, why: { type: "string" } },
              },
            },
            basedOn: { type: "object" },
          },
        },
        Error: { type: "object", properties: { error: { type: "string" } } },
      },
    },
    paths: {
      "/api/stanley/audience": {
        get: {
          operationId: "getAudienceVibes",
          summary: "What the creator's fans are into (aggregates only)",
          responses: {
            "200": { description: "Audience vibes", content: { "application/json": { schema: { $ref: "#/components/schemas/AudienceVibes" } } } },
            "401": { description: "Bad or missing key", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
            "429": { description: "Over 60 requests a minute" },
          },
        },
      },
      "/api/stanley/ideas": {
        get: {
          operationId: "getContentIdeas",
          summary: "About 5 content ideas and 3 Stan product ideas grounded in the audience numbers",
          parameters: [{ name: "fresh", in: "query", required: false, schema: { type: "string", enum: ["1"] }, description: "Regenerate instead of the 10-minute cache" }],
          responses: {
            "200": { description: "Ideas", content: { "application/json": { schema: { $ref: "#/components/schemas/ContentIdeas" } } } },
            "401": { description: "Bad or missing key" },
            "429": { description: "Over 60 requests a minute" },
          },
        },
      },
      "/api/stanley/briefing": {
        get: {
          operationId: "getStanleyBriefing",
          summary: "Plain-text briefing to paste or upload into Stanley's Brain",
          parameters: [
            { name: "t", in: "query", required: false, schema: { type: "string" }, description: "Expiring read-only link token (instead of the Bearer key)" },
            { name: "download", in: "query", required: false, schema: { type: "string", enum: ["1"] }, description: "Serve as a .md file" },
          ],
          responses: { "200": { description: "Briefing", content: { "text/plain": { schema: { type: "string" } } } }, "401": { description: "Bad key or expired link" } },
        },
      },
    },
  };
  return NextResponse.json(spec, { headers: { "cache-control": "public, max-age=300" } });
}
