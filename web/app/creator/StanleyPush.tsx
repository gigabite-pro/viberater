// "Send to Stanley" on /creator: push this creator's aggregate recap INTO Stanley.
// Route 1: connect Stanley's own MCP server (OAuth, scope "chat"), then Send now / auto-recap.
// Route 2: Stanley's number: "Text Stanley from my phone" (sms: link, the creator's own phone)
//          or Send now / auto-recap through the outbox + Mac iMessage relay.
// See lib/stanley-send.ts, lib/stanley-oauth.ts, CONTEXT.md "Stanley inbound".
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { disconnectStanleyMcp, startStanleyOAuth } from "@/lib/stanley-oauth";
import { sendToStanley, setStanleyLink, smsHref, stanleyStatus } from "@/lib/stanley-send";

const ink = "#1a1a1a", paper = "#fff6e9", tomato = "#ff5a36", sun = "#ffd23f", mint = "#7ee0b5";
const box = { border: `2px solid ${ink}`, borderRadius: 14, boxShadow: `4px 4px 0 ${ink}`, background: "#fff", padding: 18 };
const small = { ...box, padding: "8px 14px", fontSize: 15, fontWeight: 900, cursor: "pointer", boxShadow: `2px 2px 0 ${ink}`, color: ink, textDecoration: "none", display: "inline-block" };
const input = { padding: "8px 10px", fontSize: 15, border: `2px solid ${ink}`, borderRadius: 10, minWidth: 180 };

const keyOk = (k: string) => Boolean(process.env.CREATOR_KEY) && k === process.env.CREATOR_KEY;

const REASONS: Record<string, string> = {
  no_stanley_link: "Connect Stanley or add Stanley's number first.",
  too_soon: "Just sent one. Give it a minute.",
  no_data: "No audience data yet.",
  already_sent: "Already sent.",
  stanley_auth: "Stanley's connection expired. Connect it again.",
  stanley_no_chat_tool: "Stanley's MCP didn't offer a chat tool for this account.",
};

export async function StanleyPush({
  creatorId,
  creatorKey,
  wait,
  editing,
}: {
  creatorId: string;
  creatorKey: string;
  wait?: Promise<unknown>;
  /** Open "Stanley settings" (the number field), e.g. from the number chip's Edit link. */
  editing?: boolean;
}) {
  const back = (m: string) => redirect(`/creator?key=${encodeURIComponent(creatorKey)}&msg=${encodeURIComponent(m)}#stanley-${creatorId}`);

  async function connect(form: FormData) {
    "use server";
    const k = String(form.get("key"));
    if (!keyOk(k)) return;
    let url: string;
    try {
      url = await startStanleyOAuth(String(form.get("creator")), `/creator?key=${encodeURIComponent(k)}`);
    } catch {
      return back("Couldn't reach Stanley's sign-in. Try again in a moment.");
    }
    redirect(url);
  }
  async function disconnect(form: FormData) {
    "use server";
    if (!keyOk(String(form.get("key")))) return;
    await disconnectStanleyMcp(String(form.get("creator")));
    back("Stanley MCP disconnected.");
  }
  async function save(form: FormData) {
    "use server";
    if (!keyOk(String(form.get("key")))) return;
    try {
      await setStanleyLink(String(form.get("creator")), {
        phone: String(form.get("phone") ?? ""),
        autoRecap: form.get("auto") === "on",
        includePhotos: form.get("photos") === "on",
      });
    } catch {
      return back("That doesn't look like a phone number.");
    }
    back("Saved your Stanley settings.");
  }
  async function send(form: FormData) {
    "use server";
    if (!keyOk(String(form.get("key")))) return;
    const out = await sendToStanley(String(form.get("creator")), { kind: "manual" });
    if (!out.ok) return back(REASONS[out.reason] ?? `Couldn't send (${out.reason}).`);
    const reply = out.ok && out.reply ? ` Stanley says: “${out.reply.slice(0, 240)}”` : "";
    back(
      out.via === "mcp"
        ? `Sent to Stanley through its MCP ✓${reply}`
        : out.simulated
          ? `Recap ready for ${out.to} (test number: not actually texted).`
          : `Texting Stanley at ${out.to} ✓ (${out.channel}).`,
    );
  }

  await wait?.catch(() => null); // render after the sections above (one DB load at a time)
  const [status, preview, raw] = await Promise.all([
    stanleyStatus(creatorId),
    sendToStanley(creatorId, { kind: "manual", dryRun: true }).catch(() => null),
    sql<{ phone: string | null }[]>`select phone from stanley_links where creator_id = ${creatorId}`,
  ]);
  const link = status.link;
  const phone = raw[0]?.phone ?? null;
  const body = preview?.body ?? null;
  const textBody = body?.split("\n\n--- Full")[0] ?? null;
  const hidden = (
    <>
      <input type="hidden" name="key" value={creatorKey} />
      <input type="hidden" name="creator" value={creatorId} />
    </>
  );

  return (
    <div id={`stanley-${creatorId}`} style={{ ...box, display: "flex", flexDirection: "column", gap: 14, background: "#fffdf8" }}>
      <div style={{ fontWeight: 900, fontSize: 20 }}>Send to Stanley 📤</div>
      <div style={{ fontSize: 15, opacity: 0.75 }}>
        Close the loop: tonight&apos;s meetup becomes Stanley&apos;s next posts. Vibe-Rater hands Stanley who showed up (totals),
        what the room was into, 3 post ideas and the bump photos. Automatically when an event ends, or right now.
      </div>

      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <span style={{ ...small, background: link?.mcpConnected ? mint : paper, cursor: "default" }}>
          {link?.mcpConnected ? "✓ Stanley MCP connected" : "Stanley MCP: not connected"}
        </span>
        <a
          href={`/creator?key=${encodeURIComponent(creatorKey)}&stanley=edit#stanley-${creatorId}`}
          style={{ ...small, background: phone ? mint : paper }}
          title="Add or change the number you text Stanley on"
        >
          {phone ? `✓ Stanley's number ${link?.phone} · Edit` : "+ Add Stanley's number"}
        </a>
        {link ? <span style={{ fontSize: 14, opacity: 0.6 }}>Auto-recap after events: {link.autoRecap ? "on" : "off"}</span> : null}
      </div>

      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <form action={send}>{hidden}<button style={{ ...small, background: tomato, color: "#fff" }}>Send to Stanley now</button></form>
        {phone && textBody ? (
          <a href={smsHref(phone, textBody)} style={{ ...small, background: sun }}>Text Stanley from my phone</a>
        ) : null}
        {link?.mcpConnected ? (
          <form action={disconnect}>{hidden}<button style={small}>Disconnect MCP</button></form>
        ) : (
          <form action={connect}>{hidden}<button style={{ ...small, background: sun }}>Connect Stanley (MCP)</button></form>
        )}
      </div>

      <details open={editing || undefined}>
        <summary style={{ cursor: "pointer", fontWeight: 700 }}>Stanley settings</summary>
        <form action={save} style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10, fontSize: 15 }}>
          {hidden}
          <label>
            The number you text Stanley on:{" "}
            <input name="phone" defaultValue={phone ?? ""} placeholder="+1 416 555 0100" style={input} autoFocus={editing} />
            <span style={{ fontSize: 13, opacity: 0.6 }}> (optional, change or clear it anytime)</span>
          </label>
          <label><input type="checkbox" name="auto" defaultChecked={link?.autoRecap ?? true} /> Send Stanley a recap when an event ends</label>
          <label><input type="checkbox" name="photos" defaultChecked={link?.includePhotos ?? true} /> Include bump-photo links (no names)</label>
          <div style={{ marginTop: 4 }}><button style={small}>Save</button></div>
          <div style={{ fontSize: 13, opacity: 0.6 }}>
            Connect (MCP) signs you in on Stanley and lets Vibe-Rater send it chat messages only (scope &quot;chat&quot;, never &quot;publish&quot;).
          </div>
        </form>
      </details>

      {status.sends.length ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
          <b>Sent to Stanley</b>
          {status.sends.map((s) => (
            <div key={s.at}>
              {new Date(s.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Toronto" })} ·{" "}
              {s.kind === "recap" ? `auto-recap${s.event ? ` for “${s.event}”` : ""}` : "sent by you"} · {s.channel ?? "sending…"}
              {s.reply ? <div style={{ opacity: 0.75, marginLeft: 12 }}>🤖 {s.reply.slice(0, 300)}</div> : null}
            </div>
          ))}
          {status.textReplies.map((r) => (
            <div key={r.at} style={{ opacity: 0.75 }}>🤖 Stanley texted back: {r.body.slice(0, 300)}</div>
          ))}
        </div>
      ) : null}

      {body ? (
        <details>
          <summary style={{ cursor: "pointer", fontWeight: 700 }}>Preview what Stanley gets</summary>
          <pre style={{ fontFamily: "ui-monospace, monospace", fontSize: 13, background: paper, border: `2px solid ${ink}`, borderRadius: 8, padding: 10, whiteSpace: "pre-wrap", maxHeight: 360, overflow: "auto" }}>
            {textBody}
          </pre>
        </details>
      ) : null}
    </div>
  );
}
