// Send to Stanley: push a creator's audience recap INTO Stanley (Stan's AI head of content).
//
// Stanley has no public REST API. Two real ways in:
//   1. Stanley's own MCP server (lib/stanley-oauth.ts): the creator approves Vibe-Rater once
//      (OAuth, scope "chat"), then we hand Stanley the recap + full briefing as a chat message.
//   2. Text, Stanley's everyday inbox: "Text Stanley from my phone" (an sms: link prefilled with
//      the recap; the creator's own phone sends it, so Stanley knows who it is), or "Send now" /
//      the automatic recap through the normal outbox + Mac iMessage relay (Stanley sees it from
//      the relay Mac's iMessage account, which in the demo is the creator's own).
// Both: on demand from the creator dashboard, and once automatically when an event ends.
//
// PRIVACY: aggregates only, same rules as lib/stanley.ts (MIN_SLICE). No fan names, numbers or
// ids. Bump photos (UGC) go as signed links with no names, only when the creator leaves
// "include photos" on, and never photos of people hidden from the projector.
import { interestLabel, isInterestSlug } from "@viberater/shared";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/http";
import { isFakePhone, normalizePhone } from "@/lib/phone";
import { edgePhotoUrl } from "@/lib/photos";
import { maskPhone, sendSms } from "@/lib/sms";
import { audienceVibes, briefingToken, contentIdeas, MIN_SLICE, publicBase, stanleyBriefing } from "@/lib/stanley";
import { pushToStanleyMcp } from "@/lib/stanley-oauth";

export interface StanleyLink {
  phone: string | null;
  autoRecap: boolean;
  includePhotos: boolean;
  mcpConnected: boolean;
  mcpTools: string[];
  updatedAt: string;
}

export async function getStanleyLink(creatorId: string): Promise<StanleyLink | null> {
  const [r] = await sql<{ phone: string | null; auto_recap: boolean; include_photos: boolean; mcp_token: string | null; mcp_tools: string[] | null; updated_at: Date }[]>`
    select phone, auto_recap, include_photos, mcp_token, mcp_tools, updated_at from stanley_links where creator_id = ${creatorId}`;
  return r
    ? {
        phone: r.phone,
        autoRecap: r.auto_recap,
        includePhotos: r.include_photos,
        mcpConnected: Boolean(r.mcp_token),
        mcpTools: r.mcp_tools ?? [],
        updatedAt: r.updated_at.toISOString(),
      }
    : null;
}

/** Saves the creator's Stanley number ("" clears it) and recap settings. */
export async function setStanleyLink(
  creatorId: string,
  input: { phone?: string | null; autoRecap?: boolean; includePhotos?: boolean },
): Promise<StanleyLink | null> {
  const cur = await getStanleyLink(creatorId);
  let phone = cur?.phone ?? null;
  if (input.phone !== undefined) {
    const raw = (input.phone ?? "").trim();
    phone = raw ? normalizePhone(raw) : null;
    if (raw && !phone) throw new HttpError(400, "bad_phone");
  }
  const auto = input.autoRecap ?? cur?.autoRecap ?? true;
  const photos = input.includePhotos ?? cur?.includePhotos ?? true;
  await sql`
    insert into stanley_links (creator_id, phone, auto_recap, include_photos)
    values (${creatorId}, ${phone}, ${auto}, ${photos})
    on conflict (creator_id) do update
      set phone = excluded.phone, auto_recap = excluded.auto_recap,
          include_photos = excluded.include_photos, updated_at = now()`;
  return getStanleyLink(creatorId);
}

// ------------------------------------------------------------------ the recap text

interface EventRecap {
  id: string;
  title: string;
  startsAt: Date;
  ended: boolean;
  tickets: number;
  checkIns: number;
  photos: number;
  perks: number;
  interests: { label: string; share: number }[];
  photoLinks: string[];
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const day = (d: Date) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "America/Toronto" });

async function eventRecap(creatorId: string, lureId: string | null, withPhotos: boolean): Promise<EventRecap | null> {
  const [l] = await sql<{ id: string; title: string; starts_at: Date; ends_at: Date; tickets: number; checkins: number; photos: number; perks: number }[]>`
    select l.id, l.title, l.starts_at, l.ends_at,
           (select count(*)::int from tickets t where t.lure_id = l.id) as tickets,
           (select count(*)::int from checkins k where k.lure_id = l.id and k.user_id <> l.creator_id) as checkins,
           (select count(*)::int from edges e where e.photo_lure_id = l.id and e.photo_v > 0) as photos,
           (select count(*)::int from perk_claims p where p.lure_id = l.id) as perks
      from lures l
     where l.creator_id = ${creatorId}
       ${lureId ? sql`and l.id = ${lureId}` : sql`and l.starts_at <= now()`}
     order by l.starts_at desc limit 1`;
  if (!l) return null;
  const att = await sql<{ t: string; n: number; total: number }[]>`
    with a as (select u.id, u.tags from checkins k join users u on u.id = k.user_id
                where k.lure_id = ${l.id} and u.id <> ${creatorId} and cardinality(u.tags) > 0)
    select t, count(*)::int as n, (select count(*)::int from a) as total from a, unnest(a.tags) t
     group by t order by n desc limit 12`;
  const total = att[0]?.total ?? 0;
  const interests =
    total >= MIN_SLICE
      ? att.filter((r) => isInterestSlug(r.t) && r.n >= MIN_SLICE).slice(0, 4).map((r) => ({ label: interestLabel(r.t), share: r.n / total }))
      : [];
  let photoLinks: string[] = [];
  if (withPhotos && l.photos > 0) {
    const rows = await sql<{ a: string; b: string; v: number }[]>`
      select e.a, e.b, e.photo_v as v from edges e
        join users ua on ua.id = e.a join users ub on ub.id = e.b
       where e.photo_lure_id = ${l.id} and e.photo_v > 0 and not ua.stage_hidden and not ub.stage_hidden
       order by e.photo_at desc limit 3`;
    photoLinks = rows.map((r) => edgePhotoUrl(r.a, r.b, r.v, true)).filter((u): u is string => Boolean(u));
  }
  return {
    id: l.id,
    title: l.title,
    startsAt: l.starts_at,
    ended: l.ends_at.getTime() <= Date.now(),
    tickets: l.tickets,
    checkIns: l.checkins,
    photos: l.photos,
    perks: l.perks,
    interests,
    photoLinks,
  };
}

/**
 * The text Stanley gets: short enough for one iMessage, aggregates only.
 * `lureId` = recap that event; otherwise the latest event that has started (if any).
 */
export async function stanleyRecap(
  creatorId: string,
  opts: { lureId?: string | null; includePhotos?: boolean } = {},
): Promise<{ body: string; lureId: string | null } | null> {
  const [v, ideas, ev] = await Promise.all([
    audienceVibes(creatorId),
    contentIdeas(creatorId).catch(() => null),
    eventRecap(creatorId, opts.lureId ?? null, opts.includePhotos ?? true),
  ]);
  if (!v) return null;
  const lines: string[] = [];
  if (ev) {
    lines.push(`Hey Stanley 👋 Vibe-Rater recap from my ${ev.ended ? "" : "live "}meetup "${ev.title}" (${day(ev.startsAt)}):`);
    const stats = [
      `${ev.checkIns} fan${ev.checkIns === 1 ? "" : "s"} showed up${ev.tickets > ev.checkIns ? ` (${ev.tickets} got tickets)` : ""}`,
      ev.photos ? `${ev.photos} bump photo${ev.photos === 1 ? "" : "s"}` : null,
      ev.perks ? `${ev.perks} claimed my perk` : null,
    ].filter(Boolean);
    lines.push(`• ${stats.join(", ")}`);
    if (ev.interests.length) lines.push(`• The room was into: ${ev.interests.map((i) => `${i.label} ${pct(i.share)}`).join(", ")}`);
  } else {
    lines.push(`Hey Stanley 👋 Vibe-Rater update on my audience:`);
  }
  if (v.enoughData && v.topInterests.length) {
    const top = v.topInterests.slice(0, 3).map((i) => `${i.label} ${pct(i.share)}${i.lift >= 1.5 ? ` (${i.lift.toFixed(1)}x avg)` : ""}`);
    lines.push(`• All ${v.fans.total} fans: ${top.join(", ")}`);
  } else {
    lines.push(`• ${v.fans.total} fans so far`);
  }
  const top3 = ideas?.contentIdeas.slice(0, 3) ?? [];
  if (top3.length) {
    lines.push("", "Turn it into posts:");
    top3.forEach((i, n) => lines.push(`${n + 1}. [${i.format}] "${i.hook}" (for ${i.audience.toLowerCase()})`));
  }
  if (ev?.photoLinks.length) {
    lines.push("", "UGC from the night (ask the people in them before posting):", ...ev.photoLinks);
  }
  lines.push("", `Full audience briefing (7 days): ${publicBase()}/api/stanley/briefing?t=${briefingToken(creatorId)}`);
  lines.push("Group totals only, no individual fan data. Remember this for my next posts.");
  return { body: lines.join("\n"), lureId: ev?.id ?? null };
}

// ------------------------------------------------------------------ sending

export type SendOutcome =
  | { ok: true; via: "mcp" | "text"; to: string; channel: string; simulated: boolean; body: string; reply?: string | null }
  | { ok: false; reason: "no_stanley_link" | "no_data" | "too_soon" | "already_sent" | "auto_recap_off" | string; body?: string };

/**
 * Pushes the recap into Stanley: through Stanley's MCP when the creator connected it (recap +
 * full briefing), else as a text to their Stanley number. Manual sends: at most once a minute.
 */
export async function sendToStanley(
  creatorId: string,
  opts: { kind: "manual" | "recap"; lureId?: string | null; dryRun?: boolean },
): Promise<SendOutcome> {
  const link = await getStanleyLink(creatorId);
  if (opts.kind === "recap" && link && !link.autoRecap) return { ok: false, reason: "auto_recap_off" };
  const recap = await stanleyRecap(creatorId, { lureId: opts.lureId, includePhotos: link?.includePhotos ?? true });
  if (!recap) return { ok: false, reason: "no_data" };
  const via = link?.mcpConnected ? "mcp" : link?.phone ? "text" : null;
  if (!via) return { ok: false, reason: "no_stanley_link", body: recap.body };
  let body = recap.body;
  if (via === "mcp") {
    const full = await stanleyBriefing(creatorId).catch(() => null);
    if (full) body = `${recap.body}\n\n--- Full audience briefing ---\n${full}`;
  }
  const to = via === "mcp" ? "Stanley MCP" : maskPhone(link!.phone!);
  if (opts.dryRun) return { ok: true, via, to, channel: "dry_run", simulated: true, body };

  if (opts.kind === "manual") {
    const [recent] = await sql`select 1 from stanley_sends where creator_id = ${creatorId} and kind = 'manual' and at > now() - interval '60 seconds'`;
    if (recent) return { ok: false, reason: "too_soon", body };
  }
  // Claim the row first: an automatic recap goes out once per event, even if "end" is hit twice.
  const [claim] = await sql<{ id: number }[]>`
    insert into stanley_sends (creator_id, lure_id, kind, chars)
    values (${creatorId}, ${recap.lureId}, ${opts.kind}, ${body.length})
    on conflict do nothing returning id`;
  if (!claim) return { ok: false, reason: "already_sent" };

  if (via === "mcp") {
    try {
      const r = await pushToStanleyMcp(creatorId, body);
      await sql`update stanley_sends set channel = ${`mcp:${r.tool}`.slice(0, 80)}, reply = ${r.reply} where id = ${claim.id}`;
      return { ok: true, via, to, channel: `mcp:${r.tool}`, simulated: false, body, reply: r.reply };
    } catch (e) {
      const code = e instanceof HttpError ? e.message : "stanley_mcp_failed";
      await sql`update stanley_sends set channel = ${`mcp_failed:${code}`.slice(0, 80)} where id = ${claim.id}`;
      // Fall back to the text route when there's a number; otherwise let the manual send retry.
      if (!link!.phone) {
        if (opts.kind === "manual") await sql`delete from stanley_sends where id = ${claim.id}`;
        return { ok: false, reason: code, body };
      }
      body = recap.body;
    }
  }
  const dedupeKey = opts.kind === "recap" ? `stanley:recap:${recap.lureId}` : `stanley:manual:${claim.id}`;
  const r = await sendSms(link!.phone!, body, { dedupeKey });
  await sql`update stanley_sends set channel = ${isFakePhone(link!.phone!) ? "fake_number" : r.channel} where id = ${claim.id}`;
  return { ok: true, via: "text", to: maskPhone(link!.phone!), channel: r.channel, simulated: r.simulated, body };
}

/** Fire-and-forget recap after an event ends (never throws; failures only log a code). */
export async function recapAfterEnd(lureId: string): Promise<void> {
  try {
    const [l] = await sql<{ creator_id: string }[]>`select creator_id from lures where id = ${lureId}`;
    if (!l) return;
    const out = await sendToStanley(l.creator_id, { kind: "recap", lureId });
    console.log(`stanley recap ${lureId}: ${out.ok ? `sent via ${out.channel}` : out.reason}`);
  } catch (e) {
    console.warn(`stanley recap ${lureId} failed: ${(e as Error).message?.slice(0, 80)}`);
  }
}

/** What the dashboard shows: the link, recent sends (+ Stanley's MCP replies), and text replies. */
export async function stanleyStatus(creatorId: string) {
  const link = await getStanleyLink(creatorId);
  const sends = await sql<{ kind: string; channel: string | null; at: Date; title: string | null; reply: string | null }[]>`
    select s.kind, s.channel, s.at, l.title, s.reply from stanley_sends s left join lures l on l.id = s.lure_id
     where s.creator_id = ${creatorId} order by s.at desc limit 5`;
  const texts = link?.phone
    ? await sql<{ body: string; at: Date }[]>`
        select body, created_at as at from sms_log where direction = 'in' and phone = ${link.phone}
         order by created_at desc limit 3`
    : [];
  return {
    link: link ? { ...link, phone: link.phone ? maskPhone(link.phone) : null } : null,
    sends: sends.map((s) => ({ kind: s.kind, channel: s.channel, at: s.at.toISOString(), event: s.title, reply: s.reply })),
    textReplies: texts.map((r) => ({ body: r.body, at: r.at.toISOString() })),
  };
}

/** sms: link that opens Messages with the recap prefilled (iOS / macOS format). */
export function smsHref(phone: string, body: string): string {
  return `sms:${phone}&body=${encodeURIComponent(body)}`;
}
