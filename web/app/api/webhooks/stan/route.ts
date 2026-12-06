// POST /api/webhooks/stan — Zapier ("Stan → New Customer" → "Webhooks by Zapier: POST")
// when someone grabs the creator's Vibe Pass lead magnet. Pre-creates the fan with name +
// phone + (hashed) email, connects them to the creator, and texts them a welcome. Their
// reply gets the app link (web/lib/stan.ts). When they later tap "Continue with Google"
// with the same email, /api/auth/google/complete matches email_hash and signs them into
// THIS account. Auth: header x-vr-webhook-secret, or ?key= (easier to paste into Zapier).
import { NextResponse } from "next/server";
import { z } from "zod";
import { sql } from "@/lib/db";
import { firstName, handler, HttpError } from "@/lib/http";
import { emailHash } from "@/lib/pepper";
import { normalizePhone } from "@/lib/phone";
import { emit } from "@/lib/realtime";
import { welcomeLead } from "@/lib/stan";
import { answerSignals, applySignals, ensureTicket, rememberLabel } from "@/lib/teaser";
import { withFreshUsername } from "@/lib/username";

const str = (max: number) => z.string().trim().max(max).optional();
// Zapier field names vary; accept the common spellings.
const Raw = z.object({
  name: str(60), full_name: str(60), first_name: str(40), last_name: str(40),
  phone: str(30), phone_number: str(30), phoneNumber: str(30),
  email: str(200),
  // Optional form question: "Your #1 artist or creator right now?" (map it to `vibe` in Zapier).
  vibe: str(120), favorite: str(120), answer: str(120),
  creator: str(40),
});

export const POST = handler(async (req: Request) => {
  const secret = process.env.STAN_WEBHOOK_SECRET;
  const given = req.headers.get("x-vr-webhook-secret") ?? new URL(req.url).searchParams.get("key");
  if (!secret || given !== secret) throw new HttpError(401, "unauthorized");

  const ct = req.headers.get("content-type") ?? "";
  const json = ct.includes("application/x-www-form-urlencoded")
    ? Object.fromEntries(new URLSearchParams(await req.text()))
    : await req.json().catch(() => null);
  const parsed = Raw.safeParse(json);
  if (!parsed.success) throw new HttpError(400, "bad_body");
  const b = parsed.data;
  const name = (b.name || b.full_name || [b.first_name, b.last_name].filter(Boolean).join(" ")).trim() || "Friend";
  const phone = normalizePhone(b.phone || b.phone_number || b.phoneNumber || "");
  if (!phone) throw new HttpError(400, "bad_phone");
  const email = b.email && z.string().email().safeParse(b.email).success ? b.email : null;

  const [creator] = b.creator
    ? await sql<{ id: string; name: string }[]>`select id, name from users where username = ${b.creator} and is_creator`
    : await sql<{ id: string; name: string }[]>`
        select id, name from users where is_creator
         order by (username = ${process.env.STAN_CREATOR ?? ""}) desc, created_at limit 1`;

  const hash = email ? emailHash(email) : null;
  // Don't steal an email hash another account already owns.
  const [owner] = hash ? await sql<{ id: string; phone: string | null }[]>`select id, phone from users where email_hash = ${hash}` : [];
  const useHash = hash && (!owner || owner.phone === phone) ? hash : null;
  const [user] = await withFreshUsername(name, "fan", (username) => sql<{ id: string; name: string; inserted: boolean }[]>`
    insert into users (username, name, phone, email_hash, creator_id, onboarded)
    values (${username}, ${name}, ${phone}, ${useHash}, ${creator?.id ?? null}, true)
    on conflict (phone) do update set
      creator_id = coalesce(users.creator_id, excluded.creator_id),
      email_hash = coalesce(users.email_hash, excluded.email_hash)
    returning id, name, (xmax = 0) as inserted`);
  if (creator) await sql`insert into edges (a, b, source) values (${user.id}, ${creator.id}, 'stan') on conflict do nothing`;
  if (user.inserted) await emit("user_joined", { userId: user.id, name: firstName(name), via: "stan" });

  // The download hook: match their answer to the creator's community, and save them a ticket.
  const answer = b.vibe || b.favorite || b.answer;
  if (answer) {
    const signals = await answerSignals(answer);
    if (signals) {
      await applySignals(user.id, signals);
      rememberLabel(user.id, signals.label);
    }
  }
  if (creator) await ensureTicket(user.id, creator.id);

  const text = await welcomeLead({ id: user.id, name: user.name || name, phone }, creator?.name ?? null);
  return NextResponse.json({ ok: true, new: user.inserted, text });
});
