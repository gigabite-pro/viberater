// GET /api/calendar/suggestions — "people you've met who are on Vibe-Rater".
// Calendar attendees (+ people you email, if Gmail is connected) are fetched through
// Composio, hashed in memory and matched against users' email hashes. Nothing from the
// calendar or inbox is stored; only connections the user accepts (POST
// /api/calendar/accept) become edges.
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import {
  composioConfigured,
  fetchCalendarContacts,
  fetchEmailContacts,
  FIXTURE_CALENDAR,
  getGoogleIdentity,
  googleConnected,
  type CalendarContact,
} from "@/lib/composio";
import { sql } from "@/lib/db";
import { firstName, handler } from "@/lib/http";
import { emailHash, pairToken } from "@/lib/pepper";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const me = await requireUser(req);

  type Contact = CalendarContact & { emails: number };
  let contacts: Contact[];
  let placeholder = false;
  if (!composioConfigured("google")) {
    contacts = FIXTURE_CALENDAR.map((c) => ({ ...c, emails: 0 }));
    placeholder = true;
  } else if (!(await googleConnected(me.id))) {
    return NextResponse.json({ connected: false, placeholder: false, scanned: 0, people: [] });
  } else {
    const self = await getGoogleIdentity(me.id).catch(() => null);
    const [cal, mail] = await Promise.all([
      fetchCalendarContacts(me.id, self?.email),
      googleConnected(me.id, "gmail")
        .then((ok) => (ok ? fetchEmailContacts(me.id, self?.email) : []))
        .catch(() => []), // Gmail is optional: never fail suggestions because of it
    ]);
    const merged = new Map<string, Contact>(cal.map((c) => [c.email, { ...c, emails: 0 }]));
    for (const m of mail) {
      const c = merged.get(m.email) ?? { email: m.email, meetings: 0, upcoming: 0, emails: 0 };
      c.emails += m.emails;
      merged.set(m.email, c);
    }
    contacts = [...merged.values()];
  }

  const byHash = new Map(contacts.map((c) => [emailHash(c.email), c]));
  const hashes = [...byHash.keys()];
  const rows = hashes.length
    ? await sql<{ id: string; name: string; email_hash: string }[]>`
        select u.id, u.name, u.email_hash from users u
         where u.email_hash = any(${hashes}) and u.id <> ${me.id} and u.onboarded
           and not exists (
             select 1 from edges e
              where least(e.a, e.b) = least(u.id, ${me.id}::uuid)
                and greatest(e.a, e.b) = greatest(u.id, ${me.id}::uuid))`
    : [];

  const people = rows
    .map((r) => {
      const c = byHash.get(r.email_hash)!;
      return {
        userId: r.id,
        name: firstName(r.name),
        meetings: c.meetings,
        upcoming: c.upcoming,
        emails: c.emails,
        token: pairToken("cal", me.id, r.id),
      };
    })
    .sort((a, b) => b.meetings + b.upcoming + b.emails - (a.meetings + a.upcoming + a.emails));

  return NextResponse.json({ connected: true, placeholder, scanned: contacts.length, people });
});
