// Stan lead magnet -> text onboarding. Every sign-up gets a welcome text with a personal hook
// ("6 people in Maya's crew are into Fred again.. too"); any reply gets their personal teaser
// link (stan_state: null -> 'welcomed' -> 'linked'). "LINK" resends it any time.
import { offerSms } from "@viberater/shared";
import { sql } from "./db";
import { firstName } from "./http";
import { sendSms } from "./sms";
import { hookLine, teaserFor, teaserToken } from "./teaser";

/** The /get page; with a user id, their personal teaser (blurred matches + ticket). */
export function appLink(userId?: string): string {
  if (process.env.APP_LINK) return process.env.APP_LINK;
  const base = process.env.PUBLIC_URL?.replace(/\/$/, "") || "http://localhost:3000";
  return userId ? `${base}/get?t=${teaserToken(userId)}` : `${base}/get`;
}

export async function welcomeLead(user: { id: string; name: string; phone: string }, creatorName: string | null) {
  // Every sign-up gets the full welcome -> reply -> link flow, even a number that already
  // has the app (easier to demo, and the link just opens the app they have).
  const via = creatorName ? `${firstName(creatorName)}'s Vibe Pass` : "a Vibe Pass";
  const t = await teaserFor(user.id).catch(() => null);
  const hook = t ? ` ${hookLine(t)}` : "";
  const ticket = t?.ticket ? ` Ticket #${String(t.ticket.code).padStart(3, "0")} saved.` : "";
  // The offer goes first: iMessage previews cut off after a line or two.
  await sendSms(
    user.phone,
    `Hey ${firstName(user.name)}! It's Vibe-Rater, from ${via}. ${offerSms(t?.event)} 🎟️${hook}${ticket} Reply VIBE to see who.`,
  );
  await sql`update users set stan_state = 'welcomed' where id = ${user.id}`;
  return "welcomed";
}

/** Handles a reply from a welcomed lead (or "LINK" from anyone). Returns null if not ours. */
export async function maybeSendAppLink(
  user: { id: string; name: string; phone: string | null },
  body: string,
): Promise<string | null> {
  const [row] = await sql<{ stan_state: string | null }[]>`select stan_state from users where id = ${user.id}`;
  const asked = /^\s*(link|app)\b/i.test(body);
  if (!user.phone || (row?.stan_state !== "welcomed" && !asked)) return null;
  const t = await teaserFor(user.id).catch(() => null);
  await sendSms(
    user.phone,
    `Here's who 👉 ${appLink(user.id)}\n` +
      `${offerSms(t?.event)} 🎟️ Sign in with Google (same email you gave Stan) to unblur them and unlock it.`,
  );
  await sql`update users set stan_state = 'linked' where id = ${user.id}`;
  return "app_link_sent";
}
