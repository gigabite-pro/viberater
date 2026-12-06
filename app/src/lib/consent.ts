// One consent round trip through Composio: open the hosted page in the system auth sheet,
// then ask the server what actually happened (the sheet's own result can't be trusted:
// people swipe it away after finishing, or the redirect back into Expo Go doesn't fire).
import * as WebBrowser from "expo-web-browser";
import type { ConnectionDetail } from "@viberater/shared";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type ConsentOutcome =
  | { ok: true }
  | { ok: false; why: "denied" | "failed" | "cancelled" | "timeout" };

/**
 * `check` reads this connection's state from the server. Polls until active or failed:
 * up to ~15 s after a redirect back, ~4 s after the sheet was closed by hand.
 */
export async function runConsent(
  redirectUrl: string,
  returnUrl: string,
  check: () => Promise<ConnectionDetail | undefined>,
): Promise<ConsentOutcome> {
  const result = await WebBrowser.openAuthSessionAsync(redirectUrl, returnUrl);
  const came = result.type === "success";
  // /api/sync/callback forwards Composio's own status as vr_status.
  const vrStatus = came ? safeParam(result.url, "vr_status") : null;
  const tries = came ? 10 : 3;
  let last: ConnectionDetail | undefined;
  for (let i = 0; i < tries; i++) {
    last = await check().catch(() => undefined);
    if (last?.state === "active") return { ok: true };
    if (last?.state === "failed") return { ok: false, why: last.reason === "denied" ? "denied" : "failed" };
    if (vrStatus === "failed" && i >= 1) return { ok: false, why: "failed" };
    await sleep(1500);
  }
  return { ok: false, why: came ? "timeout" : "cancelled" };
}

function safeParam(url: string, key: string): string | null {
  const m = url.match(new RegExp(`[?&]${key}=([^&#]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

/** Copy for a consent that didn't land. `label` is "Spotify", "YouTube", "Google"… */
export function consentCopy(label: string, why: Exclude<ConsentOutcome, { ok: true }>["why"]): string {
  switch (why) {
    case "denied":
      return `You said no on the ${label} screen. Tap to try again.`;
    case "cancelled":
      return `${label} sign-in was closed before it finished. Tap to try again.`;
    case "failed":
      return `${label} didn’t accept the connection. Tap to try again.`;
    default:
      return `Didn’t hear back from ${label}. Tap to try again.`;
  }
}
