// GET /api/sync/callback?to=<app deep link> — where Composio lands after OAuth.
// 302s back into the app so the in-app auth sheet closes itself. Only app schemes
// are allowed as targets (no open redirect). Composio's `status` hint is forwarded as
// `vr_status` (success / failed) so the app can skip polling on a refusal; the app still
// re-checks /api/sync/status for the truth. `connected_account_id` is dropped.
const APP_SCHEMES = ["exp:", "exps:", "viberater:"];

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const to = params.get("to");
  let target: URL | null = null;
  try {
    target = to ? new URL(to) : null;
  } catch {
    target = null;
  }
  if (target && APP_SCHEMES.includes(target.protocol)) {
    const status = params.get("status");
    if (status && /^[a-z_]{1,20}$/i.test(status)) target.searchParams.set("vr_status", status.toLowerCase());
    return new Response(null, { status: 302, headers: { location: target.toString() } });
  }
  return new Response("Connected. You can close this tab and head back to Vibe-Rater.", {
    status: 200,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
