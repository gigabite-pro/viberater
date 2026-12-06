// "Send to Stanley" for creator mode: hand Stan's AI head of content an aggregate recap of my
// audience + latest event (who showed up, what the room was into, 3 post ideas, bump photos).
// Server: /api/creator/stanley (web/lib/stanley-send.ts). Routes: Stanley's MCP (Connect),
// or Stanley's number (Send now through the relay, or "Text from my phone" = Messages prefilled).
import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useState } from "react";
import { Linking, Text, View } from "react-native";
import { Body, Card, ChunkyButton, Field } from "@/components/ui";
import { apiFetch, ApiError } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { getSession } from "@/lib/session";
import { color, font, space } from "@/theme";

interface StanleyStatus {
  link: { phone: string | null; autoRecap: boolean; mcpConnected: boolean } | null;
  sends: { kind: string; channel: string | null; at: string; event: string | null; reply: string | null }[];
  textReplies: { body: string; at: string }[];
  preview: string | null;
  textFromPhone: string | null;
}

async function stanley<T>(body?: unknown): Promise<T> {
  const s = getSession();
  const res = await apiFetch(
    "/api/creator/stanley",
    {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", ...(s ? { "x-vr-secret": s.secret } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    },
    60_000,
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (json as { error?: string }).error ?? "error");
  return json as T;
}

const REASONS: Record<string, string> = {
  no_stanley_link: "Add Stanley's number or connect Stanley first.",
  too_soon: "Just sent one. Give it a minute.",
  stanley_auth: "Stanley's connection expired. Connect again.",
};

export function StanleyCard() {
  const [st, setSt] = useState<StanleyStatus | null>(null);
  const [phone, setPhone] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setSt(await stanley<StanleyStatus>());
    } catch {
      /* keep the last state */
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function act(key: string, work: () => Promise<string | null>) {
    setBusy(key);
    setNote(null);
    try {
      const msg = await work();
      if (msg) setNote(msg);
      haptic.success();
      await load();
    } catch (e) {
      setNote(e instanceof ApiError && e.code === "bad_phone" ? "That doesn't look like a phone number." : "That didn't work. Try again?");
      haptic.error();
    } finally {
      setBusy(null);
    }
  }

  const send = () =>
    act("send", async () => {
      const r = await stanley<{ ok: boolean; via?: string; reason?: string; reply?: string | null; simulated?: boolean }>({ action: "send" });
      if (!r.ok) return REASONS[r.reason ?? ""] ?? `Couldn't send (${r.reason}).`;
      if (r.via === "mcp") return `Sent to Stanley ✓${r.reply ? `\n🤖 ${r.reply.slice(0, 200)}` : ""}`;
      return r.simulated ? "Recap ready (test number, not texted)." : "Texting Stanley ✓";
    });
  const connect = () =>
    act("connect", async () => {
      const r = await stanley<{ url: string }>({ action: "connect" });
      await WebBrowser.openBrowserAsync(r.url);
      return null;
    });
  const save = () =>
    act("save", async () => {
      await stanley({ action: "save", phone: phone.trim() });
      setEditing(false);
      return phone.trim() ? "Saved Stanley's number." : "Removed Stanley's number.";
    });

  const link = st?.link;
  const last = st?.sends[0];
  return (
    <Card>
      {/* Card's own style is its outer wrapper: the spacing has to live on an inner view. */}
      <View style={{ gap: space(3) }}>
      <Text style={{ fontFamily: font.black, fontSize: 20, color: color.ink }}>Send to Stanley 📤</Text>
      <Body muted style={{ fontSize: 14 }}>
        Tonight&apos;s meetup becomes Stanley&apos;s next posts: who showed up (totals), what the room was into, 3 post ideas, bump photos.
        {link?.autoRecap !== false ? " Sent automatically when you end an event." : ""}
      </Body>
      <Body style={{ fontSize: 14 }}>{link?.mcpConnected ? "✓ Stanley connected" : "Stanley not connected"}</Body>
      {link?.phone && !editing ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
          <Body style={{ fontSize: 14, flex: 1 }}>Stanley&apos;s number {link.phone}</Body>
          <ChunkyButton
            title="Edit"
            variant="paper"
            small
            onPress={() => {
              haptic.select();
              setPhone(link.phone ?? "");
              setEditing(true);
            }}
          />
        </View>
      ) : null}
      <ChunkyButton title="Send to Stanley now" onPress={send} loading={busy === "send"} disabled={!!busy} />
      {st?.textFromPhone ? (
        <ChunkyButton title="Text Stanley from my phone" variant="sunshine" small onPress={() => void Linking.openURL(st.textFromPhone!)} />
      ) : null}
      {!link?.mcpConnected ? (
        <ChunkyButton title="Connect Stanley" variant="paper" small onPress={connect} loading={busy === "connect"} disabled={!!busy} />
      ) : null}
      {!link?.phone || editing ? (
        <View style={{ gap: space(2) }}>
          <Field
            label="The number you text Stanley on (optional, change it anytime)"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="+1 416 555 0100"
            autoFocus={editing}
          />
          <View style={{ flexDirection: "row", gap: space(3) }}>
            <ChunkyButton
              title={editing && !phone.trim() ? "Remove number" : "Save"}
              variant="paper"
              small
              style={{ flex: 1 }}
              onPress={save}
              loading={busy === "save"}
              disabled={!!busy || (!phone.trim() && !link?.phone)}
            />
            {editing ? (
              <ChunkyButton
                title="Cancel"
                variant="paper"
                small
                onPress={() => {
                  setEditing(false);
                  setPhone("");
                }}
              />
            ) : null}
          </View>
        </View>
      ) : null}
      {note ? <Body style={{ fontSize: 14 }}>{note}</Body> : null}
      {last ? (
        <Body muted style={{ fontSize: 13 }}>
          Last sent {new Date(last.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
          {last.kind === "recap" ? ` · auto-recap${last.event ? ` for ${last.event}` : ""}` : ""}
          {last.reply ? `\n🤖 ${last.reply.slice(0, 200)}` : ""}
        </Body>
      ) : null}
      </View>
    </Card>
  );
}
