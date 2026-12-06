// /creator?key=<CREATOR_KEY> — the creator's side for the demo (laptop / projector):
// drop an event (texts every fan), fill the room with a demo crowd, end it.
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { audienceDNA, MIN_AUDIENCE } from "@/lib/audience";
import { addDemoCrowd, createEvent, creatorDashboard, endEvent, setPerk, STAN_HQ } from "@/lib/events";

export const dynamic = "force-dynamic";

const ink = "#1a1a1a", paper = "#fff6e9", tomato = "#ff5a36", sun = "#ffd23f";
const box = { border: `2px solid ${ink}`, borderRadius: 14, boxShadow: `4px 4px 0 ${ink}`, background: "#fff", padding: 18 };
const input = { width: "100%", padding: "12px 14px", fontSize: 17, border: `2px solid ${ink}`, borderRadius: 10, boxSizing: "border-box" as const };
const btn = (bg: string, fg = ink) => ({ ...box, background: bg, color: fg, padding: "12px 18px", fontWeight: 900, fontSize: 17, cursor: "pointer" });

function cleanUrl(v: FormDataEntryValue | null): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  try {
    const u = new URL(/^https?:\/\//.test(s) ? s : `https://${s}`);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function ok(key: string | undefined) {
  return Boolean(process.env.CREATOR_KEY) && key === process.env.CREATOR_KEY;
}

export default async function Creator({ searchParams }: { searchParams: Promise<{ key?: string; msg?: string }> }) {
  const { key, msg } = await searchParams;
  if (!ok(key)) return <main style={{ padding: 40, fontFamily: "system-ui" }}>Not found</main>;
  const { creators, live } = await creatorDashboard();
  const back = (m: string) => redirect(`/creator?key=${encodeURIComponent(key!)}&msg=${encodeURIComponent(m)}`);

  async function drop(form: FormData) {
    "use server";
    if (!ok(String(form.get("key")))) return;
    const startIn = Number(form.get("startIn") ?? 0);
    const hours = Number(form.get("hours") ?? 3);
    const pin = form.get("pin") === "on";
    const startsAt = new Date(Date.now() + startIn * 60_000);
    const r = await createEvent(String(form.get("creator")), {
      title: String(form.get("title") || "Vibe Night").slice(0, 80),
      place: String(form.get("place") || "").slice(0, 80) || null,
      lat: pin ? STAN_HQ.lat : null,
      lng: pin ? STAN_HQ.lng : null,
      startsAt,
      endsAt: new Date(startsAt.getTime() + hours * 3_600_000),
      perkTitle: String(form.get("perkTitle") || "").slice(0, 120) || null,
      perkUrl: cleanUrl(form.get("perkUrl")),
    });
    back(`Dropped. ${r.fans} fans notified (${r.texted} real texts).`);
  }
  async function crowd(form: FormData) {
    "use server";
    if (!ok(String(form.get("key")))) return;
    const n = await addDemoCrowd(String(form.get("lure")));
    back(`${n} demo people checked in.`);
  }
  async function perk(form: FormData) {
    "use server";
    if (!ok(String(form.get("key")))) return;
    await setPerk(String(form.get("lure")), String(form.get("perkTitle") || "").slice(0, 120) || null, cleanUrl(form.get("perkUrl")));
    back("Perk saved.");
  }
  async function end(form: FormData) {
    "use server";
    if (!ok(String(form.get("key")))) return;
    await endEvent(String(form.get("lure")));
    back("Event ended.");
  }

  return (
    <main style={{ minHeight: "100dvh", background: paper, color: ink, fontFamily: "system-ui, sans-serif", padding: "32px 16px" }}>
      <div style={{ maxWidth: 640, margin: "0 auto", display: "flex", flexDirection: "column", gap: 22 }}>
        <h1 style={{ fontSize: 40, margin: 0, letterSpacing: -1 }}>Drop a Vibe Lure 🎟️</h1>
        {msg ? <div style={{ ...box, background: sun, fontWeight: 700 }}>{msg}</div> : null}

        <form action={drop} style={{ ...box, display: "flex", flexDirection: "column", gap: 12 }}>
          <input type="hidden" name="key" value={key} />
          <label>Creator
            <select name="creator" style={input} defaultValue={creators[0]?.id}>
              {creators.map((c) => <option key={c.id} value={c.id}>{c.name} (@{c.username}) · {c.fans} fans</option>)}
            </select>
          </label>
          <label>What&apos;s happening<input name="title" style={input} defaultValue="Vibe Night" /></label>
          <label>Where<input name="place" style={input} defaultValue={STAN_HQ.place} /></label>
          <div style={{ display: "flex", gap: 12 }}>
            <label style={{ flex: 1 }}>Starts
              <select name="startIn" style={input} defaultValue="0">
                <option value="0">Now</option><option value="15">In 15 min</option>
                <option value="30">In 30 min</option><option value="60">In 1 hour</option>
              </select>
            </label>
            <label style={{ flex: 1 }}>Lasts
              <select name="hours" style={input} defaultValue="3">
                <option value="1">1 hour</option><option value="3">3 hours</option><option value="6">6 hours</option>
              </select>
            </label>
          </div>
          <label>Photo perk (optional): bump + snap a pic here to unlock…
            <input name="perkTitle" style={input} placeholder="20% off my course" />
          </label>
          <label>Perk link (your Stan product)<input name="perkUrl" style={input} placeholder="https://stan.store/you/p/..." /></label>
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="checkbox" name="pin" defaultChecked /> Only check in within 1.5 km of Stan HQ
          </label>
          <button type="submit" style={btn(tomato, "#fff")}>Drop it &amp; text every fan</button>
        </form>

        <h2 style={{ margin: 0 }}>Live now</h2>
        {live.length === 0 ? <p style={{ margin: 0, opacity: 0.6 }}>Nothing live.</p> : null}
        {live.map((l) => (
          <div key={l.id} style={{ ...box, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontWeight: 900, fontSize: 20 }}>{l.title}</div>
            <div style={{ opacity: 0.7 }}>
              {l.creator_name} · {l.place ?? "anywhere"} · {l.here} here · {l.photos} photos · {l.claims} perks unlocked
            </div>
            <form action={perk} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <input type="hidden" name="key" value={key} /><input type="hidden" name="lure" value={l.id} />
              <input name="perkTitle" style={input} defaultValue={l.perk_title ?? ""} placeholder="Photo perk, e.g. 20% off my course" />
              <input name="perkUrl" style={input} defaultValue={l.perk_url ?? ""} placeholder="Perk link (Stan product)" />
              <button type="submit" style={btn("#fff")}>Save perk</button>
            </form>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <form action={crowd}><input type="hidden" name="key" value={key} /><input type="hidden" name="lure" value={l.id} />
                <button type="submit" style={btn(sun)}>Add demo crowd</button></form>
              <form action={end}><input type="hidden" name="key" value={key} /><input type="hidden" name="lure" value={l.id} />
                <button type="submit" style={btn("#fff")}>End</button></form>
            </div>
          </div>
        ))}

        <h2 style={{ margin: "12px 0 0" }}>Audience DNA 🧬</h2>
        <p style={{ margin: 0, opacity: 0.6 }}>Aggregates only: no fan is ever shown individually.</p>
        {creators.map((c) => (
          <Suspense key={c.id} fallback={<div style={{ ...box, opacity: 0.6 }}>Reading {c.name}&apos;s audience…</div>}>
            <AudienceSection creatorId={c.id} />
          </Suspense>
        ))}
      </div>
    </main>
  );
}

async function AudienceSection({ creatorId }: { creatorId: string }) {
  const dna = await audienceDNA(creatorId).catch(() => null);
  if (!dna) return <div style={{ ...box, opacity: 0.6 }}>Couldn&apos;t read this audience right now.</div>;
  if (dna.top.length === 0) {
    return (
      <div style={{ ...box, opacity: 0.7 }}>
        <b>{dna.creatorName}</b> · {dna.fans} fans. Audience DNA unlocks at {MIN_AUDIENCE} fans with synced vibes.
      </div>
    );
  }
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const max = Math.max(...dna.top.map((t) => t.share), 0.01);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ ...box, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ fontWeight: 900, fontSize: 20 }}>{dna.creatorName}&apos;s fans are into…</div>
        <div style={{ opacity: 0.7 }}>{dna.fans} fans · {dna.taggedFans} with synced vibes · vs {dna.baseUsers} people on Vibe-Rater</div>
        {dna.top.map((t, i) => (
          <div key={t.slug} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontWeight: 700 }}>
              <span>{t.label}</span>
              <span>{pct(t.share)} <span style={{ fontWeight: 400, opacity: 0.55 }}>· {pct(t.baseShare)} app-wide</span></span>
            </div>
            <div style={{ height: 16, border: `2px solid ${ink}`, borderRadius: 8, background: paper, overflow: "hidden" }}>
              <div style={{ width: `${Math.max(4, (t.share / max) * 100)}%`, height: "100%", background: i < 3 ? tomato : sun, borderRight: `2px solid ${ink}` }} />
            </div>
          </div>
        ))}
      </div>

      {dna.overlaps.length > 0 ? (
        <div style={{ ...box, background: sun, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontWeight: 900, fontSize: 18 }}>Surprising overlaps</div>
          {dna.overlaps.map((o) => (
            <div key={o.slug}>
              <b>{o.label}</b> is {o.lift.toFixed(1)}× more common in your audience ({pct(o.share)} vs {pct(o.baseShare)} app-wide)
              {o.pairedWith ? <>; {pct(o.pairedWith.share)} of them are also into {o.pairedWith.label.toLowerCase()}.</> : "."}
            </div>
          ))}
        </div>
      ) : null}

      <div style={{ fontWeight: 900, fontSize: 18 }}>
        Launch next on Stan{" "}
        <span style={{ fontWeight: 400, fontSize: 14, opacity: 0.55 }}>{dna.ideasFrom === "llm" ? "· AI-suggested" : "· from your numbers"}</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
        {dna.ideas.map((idea) => (
          <div key={idea.name} style={{ ...box, padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
              <span style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", opacity: 0.6 }}>{idea.format}</span>
              <span style={{ fontWeight: 900, color: tomato }}>{idea.price}</span>
            </div>
            <div style={{ fontWeight: 900, fontSize: 17, lineHeight: 1.2 }}>{idea.name}</div>
            <div style={{ fontSize: 14, opacity: 0.75 }}>{idea.why}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
