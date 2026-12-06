// Stan lead magnet -> text onboarding. Every sign-up gets a welcome text; any reply gets
// the app link (stan_state: null -> 'welcomed' -> 'linked'). "LINK" resends it any time.
import { sql } from "./db";
import { firstName } from "./http";
import { sendSms } from "./sms";

export function appLink(): string {
  if (process.env.APP_LINK) return process.env.APP_LINK;
  const base = process.env.PUBLIC_URL?.replace(/\/$/, "");
  return base ? `${base}/get` : "http://localhost:3000/get";
}

export async function welcomeLead(user: { id: string; name: string; phone: string }, creatorName: string | null) {
  // Every sign-up gets the full welcome -> reply -> link flow, even a number that already
  // has the app (easier to demo, and the link just opens the app they have).
  const via = creatorName ? `${firstName(creatorName)}'s Vibe Pass` : "a Vibe Pass";
  await sendSms(user.phone, `Hey ${firstName(user.name)}! It's Vibe-Rater. You just grabbed ${via} 🎟️ Reply VIBE and I'll send your link.`);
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
  await sendSms(
    user.phone,
    `You're in, ${firstName(user.name)} ✨ Get Vibe-Rater: ${appLink()}\n` +
      `Sign in with Google using the same email you gave Stan and your Vibe Pass will be waiting.`,
  );
  await sql`update users set stan_state = 'linked' where id = ${user.id}`;
  return "app_link_sent";
}
