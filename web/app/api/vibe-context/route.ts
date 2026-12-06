// GET /api/vibe-context — roadmap stub: shared context for creator DM tools (e.g. SetDM).
import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "preview",
    description: "Returns consented, coarse shared-interest context between two Vibe-Rater users for follow-up tools.",
    example: { sharedInterests: ["house-dance", "run-club"], score: 91, introducedBy: "Sarah" },
  });
}
