// GET /api/sync/callback?to=<app deep link> — where Composio lands after OAuth.
// 302s back into the app so the in-app auth sheet closes itself. Only app schemes
// are allowed as targets (no open redirect). Composio's own `status` /
// `connected_account_id` hints are dropped: the app re-checks /api/sync/status.
const APP_SCHEMES = ["exp:", "exps:", "viberater:"];

export async function GET(req: Request) {
  const to = new URL(req.url).searchParams.get("to");
  let target: URL | null = null;
  try {
    target = to ? new URL(to) : null;
  } catch {
    target = null;
  }
  if (target && APP_SCHEMES.includes(target.protocol)) {
    return new Response(null, { status: 302, headers: { location: target.toString() } });
  }
  return new Response("Connected. You can close this tab and head back to Vibe-Rater.", {
    status: 200,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
