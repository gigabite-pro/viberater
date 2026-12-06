// Intro state machine: PENDING_BRIDGE -> APPROVED -> INTRO_SENT (or DECLINED).
import { interestLabel, isInterestSlug, openerGreeting, templateOpenerBody } from "@viberater/shared";
import { sql, USER_COLS, type UserRow } from "./db";
import { firstName, HttpError } from "./http";
import { secondDegree } from "./matches";
import { normalizePhone } from "./phone";
import { emit } from "./realtime";
import { sendSms } from "./sms";
import { maybeSendAppLink } from "./stan";
import { edgePhotoUrl, photoEdges } from "./photos";

export async function requestIntro(me: UserRow, targetId: string, opener?: string) {
  const match = (await secondDegree(me)).find((m) => m.targetId === targetId);
  if (!match) throw new HttpError(404, "not_reachable");
  if (match.introState === "PENDING_BRIDGE" || match.introState === "APPROVED") {
    throw new HttpError(409, "intro_already_open");
  }

  const [bridge] = await sql<UserRow[]>`select ${USER_COLS} from users where id = ${match.bridgeId}`;
  const [target] = await sql<UserRow[]>`select ${USER_COLS} from users where id = ${targetId}`;
  if (!bridge?.phone) throw new HttpError(422, "bridge_has_no_phone");

  // Short per-bridge code so a bridge with several pending asks can say "YES 7".
  const used = await sql<{ code: number }[]>`
    select code from intros where bridge = ${bridge.id} and state = 'PENDING_BRIDGE'`;
  const usedSet = new Set(used.map((u) => u.code));
  const code = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((c) => !usedSet.has(c)) ?? 10 + usedSet.size;

  const shared = match.sharedInterests.filter(isInterestSlug).map(interestLabel);
  const finalOpener = `${openerGreeting(firstName(me.name), firstName(target.name))} ${
    opener?.trim() || templateOpenerBody(shared)
  }`;

  const [intro] = await sql<{ id: string }[]>`
    insert into intros (code, requester, bridge, target, opener, score)
    values (${code}, ${me.id}, ${bridge.id}, ${targetId}, ${finalOpener}, ${match.score})
    returning id`;

  // Warm intro: remind the bridge of the moment they met (their bump photo together).
  const photo = (await photoEdges(me.id, [bridge.id])).get(bridge.id);
  const memory = photo
    ? `\n📸 Remember ${photo.lureTitle ?? "your bump"}? ${edgePhotoUrl(me.id, bridge.id, photo.v, true)}`
    : "";
  await sendSms(
    bridge.phone,
    `Vibe-Rater: ${firstName(me.name)} wants you to vouch them in to ${firstName(target.name)} ` +
      `(${match.score}% vibe match). Reply YES ${code} to intro them, or NO ${code} to pass.${memory}`,
  );
  await emit(
    "intro_requested",
    {
      introId: intro.id,
      requesterId: me.id,
      requesterName: firstName(me.name),
      bridgeId: bridge.id,
      bridgeName: firstName(bridge.name),
      targetId,
      score: match.score,
    },
    [me.id, bridge.id],
  );
  return { introId: intro.id, code, state: "PENDING_BRIDGE" as const };
}

const REPLY = /^\s*(yes|yep|yeah|y|no|nope|nah|n)\b[\s#:]*(\d{1,2})?/i;

/** Handles an inbound SMS (Twilio webhook or /api/dev/reply). */
export async function handleInboundSms(fromRaw: string, body: string): Promise<string> {
  const from = normalizePhone(fromRaw);
  if (!from) return "ignored";
  await sql`insert into sms_log (direction, phone, body) values ('in', ${from}, ${body.slice(0, 500)})`;

  const [bridge] = await sql<UserRow[]>`select ${USER_COLS} from users where phone = ${from}`;
  if (!bridge) return "unknown_sender";

  if (/^\s*stop\b/i.test(body)) {
    await sql`update users set discoverable = false, updated_at = now() where id = ${bridge.id}`;
    return "opted_out";
  }

  const m = body.match(REPLY);
  if (!m) return (await maybeSendAppLink(bridge, body)) ?? "unparsed";
  const yes = m[1].toLowerCase().startsWith("y");
  const code = m[2] ? Number(m[2]) : null;

  // Claim the intro atomically (one UPDATE) so a double "YES" can't send twice.
  // No open transaction while texting: on Vercel the pool is a single connection.
  const [intro] = await sql<{ id: string; requester: string; target: string; opener: string; score: number }[]>`
    update intros set state = ${yes ? "APPROVED" : "DECLINED"}, updated_at = now()
     where id = (
       select id from intros
        where bridge = ${bridge.id} and state = 'PENDING_BRIDGE'
          ${code !== null ? sql`and code = ${code}` : sql``}
        order by created_at desc limit 1
        for update skip locked)
    returning id, requester, target, opener, score`;
  if (!intro) return (await maybeSendAppLink(bridge, body)) ?? "no_pending_intro";

  const [requester] = await sql<UserRow[]>`select ${USER_COLS} from users where id = ${intro.requester}`;
  const [target] = await sql<UserRow[]>`select ${USER_COLS} from users where id = ${intro.target}`;
  const rName = firstName(requester.name);
  const tName = firstName(target.name);
  const bName = firstName(bridge.name);

  if (!yes) {
    if (requester.phone) {
      await sendSms(requester.phone, `Vibe-Rater: ${bName} is holding off on that intro for now. Plenty more vibes in the room.`);
    }
    await emit("declined", { introId: intro.id, requesterId: requester.id }, [requester.id]);
    return "declined";
  }

  // Unblur first: the projector moment shouldn't wait on Twilio.
  await emit(
    "unblur",
    {
      introId: intro.id,
      requesterId: requester.id,
      requesterName: rName,
      targetId: target.id,
      targetName: tName,
      bridgeId: bridge.id,
      bridgeName: bName,
      score: intro.score,
    },
    [requester.id, target.id, bridge.id],
  );

  // The "group text": one SMS to each side with the other's number and the opener.
  if (requester.phone && target.phone) {
    await sendSms(
      requester.phone,
      `${intro.opener}\n\n${bName} vouched for you. ${tName}'s number: ${target.phone}` +
        (target.ig ? ` · IG @${target.ig}` : ""),
    );
    await sendSms(
      target.phone,
      `${intro.opener}\n\n${bName} vouched for ${rName} (${intro.score}% vibe match). ${rName}'s number: ${requester.phone}` +
        (requester.ig ? ` · IG @${requester.ig}` : ""),
    );
  }
  await sql`update intros set state = 'INTRO_SENT', updated_at = now() where id = ${intro.id}`;
  await sendSms(from, `Done. ${rName} and ${tName} are connected. You're a legend.`);
  return "intro_sent";
}
