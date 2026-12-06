// GET /api/stanley/oauth/callback?code&state[&iss] — Stanley's consent page sends the creator
// back here. Swaps the code for tokens (PKCE), then returns to the dashboard.
import { NextResponse } from "next/server";
import { HttpError } from "@/lib/http";
import { finishStanleyOAuth } from "@/lib/stanley-oauth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function page(title: string, text: string, status = 200) {
  const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<body style="font-family:system-ui;background:#fff6e9;color:#1a1a1a;padding:40px 20px;max-width:520px;margin:auto">
<h1>${title}</h1><p style="font-size:18px">${text}</p></body>`;
  return new NextResponse(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

export async function GET(req: Request) {
  const u = new URL(req.url);
  const code = u.searchParams.get("code");
  const state = u.searchParams.get("state");
  const err = u.searchParams.get("error");
  if (err || !code || !state) return page("Stanley not connected", "Stanley didn't grant access. You can try again from your dashboard.", 400);
  try {
    const { returnTo } = await finishStanleyOAuth(state, code, u.searchParams.get("iss"));
    if (returnTo) {
      const back = new URL(returnTo, u.origin);
      back.searchParams.set("msg", "Stanley connected 🤖 Vibe-Rater can now hand it your audience recaps.");
      return NextResponse.redirect(back, 303);
    }
    return page("Stanley connected 🤖", "Vibe-Rater can now hand Stanley your audience recaps. You can close this and go back to the app.");
  } catch (e) {
    const code = e instanceof HttpError ? e.message : "error";
    console.warn(`stanley oauth callback failed: ${code}`);
    return page("Stanley not connected", `Something went wrong (${code.replace(/[^a-z0-9_]/gi, "")}). Try again from your dashboard.`, 400);
  }
}
