// POST /api/integrations/fetch { source, username?, apiKey? } — PASS-THROUGH.
// Returns { source, placeholder, picks, items } (see lib/integrations/types.ts).
// Nothing is stored or logged: not the payload, not the username, not the Hevy key.
// Placeholder mode: Strava without a Composio auth config, or a username/key source
// called without its username/key, serves fixtures with placeholder: true.
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { handler, HttpError, parseBody } from "@/lib/http";
import { extraConfigured, extraConnected } from "@/lib/integrations/composio-extra";
import { fetchDuolingo } from "@/lib/integrations/duolingo";
import { fetchHevy } from "@/lib/integrations/hevy";
import { fetchLetterboxd } from "@/lib/integrations/letterboxd";
import { fetchStrava } from "@/lib/integrations/strava";
import { EXTRA_SOURCES, type ExtraSourceResult } from "@/lib/integrations/types";

const Body = z.object({
  source: z.enum(EXTRA_SOURCES),
  username: z.string().trim().max(40).optional(),
  apiKey: z.string().trim().max(100).optional(),
});

export const POST = handler(async (req: Request) => {
  const me = await requireUser(req);
  const { source, username, apiKey } = await parseBody(req, Body);

  let res: ExtraSourceResult;
  switch (source) {
    case "strava":
      if (extraConfigured("strava") && !(await extraConnected(me.id, "strava"))) throw new HttpError(409, "not_connected");
      res = await fetchStrava(me.id);
      break;
    case "hevy":
      res = await fetchHevy(apiKey || undefined);
      break;
    case "letterboxd":
      res = await fetchLetterboxd(username || undefined);
      break;
    case "duolingo":
      res = await fetchDuolingo(username || undefined);
      break;
  }
  return NextResponse.json(res, { headers: { "cache-control": "no-store" } });
});
