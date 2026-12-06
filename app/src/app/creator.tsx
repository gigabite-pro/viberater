// Creator mode: run your own community from the phone. Drop an event (texts every fan), set a
// photo perk, fill the room with the demo crowd, hit "Pod time!", end it, and see your
// Audience DNA (what your fans are into + what to launch next on Stan). Your account becomes a
// creator when you pick "I'm a creator" at sign-in or switch modes on the Me tab.
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar } from "@/components/avatar";
import { Body, Card, Chip, ChunkyButton, Field, Mono, Title } from "@/components/ui";
import { api, ApiError, type AudienceDNA, type CreatorEvent } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { updateSession, useSession } from "@/lib/session";
import { border, color, font, radius, space } from "@/theme";

const POLL_MS = 5000;
const STARTS = [
  { label: "Now", min: 0 },
  { label: "In 15 min", min: 15 },
  { label: "In 1 hour", min: 60 },
];
const LENGTHS = [
  { label: "1 hour", h: 1 },
  { label: "3 hours", h: 3 },
];

function when(e: CreatorEvent): string {
  const now = Date.now();
  const s = new Date(e.startsAt).getTime();
  if (now >= s) return "Live now";
  const m = Math.round((s - now) / 60_000);
  return m < 60 ? `In ${m} min` : new Date(s).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export default function Creator() {
  const { session } = useSession();
  const [fans, setFans] = useState<number | null>(null);
  const [events, setEvents] = useState<CreatorEvent[]>([]);
  const [dna, setDna] = useState<AudienceDNA | null | undefined>(undefined);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Drop form
  const [title, setTitle] = useState("Vibe Night");
  const [place, setPlace] = useState("Stan HQ, 100 Queens Quay E");
  const [startIn, setStartIn] = useState(0);
  const [hours, setHours] = useState(3);
  const [pin, setPin] = useState(false);
  const [perkTitle, setPerkTitle] = useState("");
  const [perkUrl, setPerkUrl] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await api.creator();
      setFans(r.fans);
      setEvents(r.events);
    } catch (e) {
      if (e instanceof ApiError && e.code === "not_a_creator") {
        // Creator mode isn't on for this account (e.g. signed in elsewhere): turn it on.
        await api.updateMe({ isCreator: true }).catch(() => {});
      }
    }
  }, []);
  const loadDna = useCallback(() => {
    api
      .creatorDna()
      .then((r) => setDna(r.dna))
      .catch(() => setDna(null));
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      const t = setInterval(load, POLL_MS);
      return () => clearInterval(t);
    }, [load]),
  );
  useEffect(() => {
    loadDna();
  }, [loadDna]);

  async function run(key: string, work: () => Promise<string>) {
    setBusy(key);
    setNote(null);
    try {
      setNote(await work());
      haptic.success();
      await load();
    } catch (e) {
      setNote(e instanceof ApiError && e.code === "not_enough_people" ? "Need at least 2 people checked in for pods." : "That didn't work. Try again?");
      haptic.error();
    } finally {
      setBusy(null);
    }
  }

  async function switchToFan() {
    haptic.select();
    await updateSession({ mode: "fan" });
    router.replace("/bump");
  }

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: color.paper }}>
      <ScrollView
        contentContainerStyle={{ padding: space(5), gap: space(5), paddingBottom: space(12) }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              loadDna();
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
          <Avatar uri={session?.avatarUrl} name={session?.name ?? "You"} size={52} ring={color.tomato} />
          <View style={{ flex: 1 }}>
            <Mono style={{ fontSize: 12 }}>CREATOR MODE</Mono>
            <Title style={{ fontSize: 28, lineHeight: 32 }}>{session?.name?.split(" ")[0] ?? "Your"}&apos;s crew</Title>
          </View>
          <ChunkyButton title="Fan mode" variant="paper" small onPress={() => void switchToFan()} />
        </View>

        <Card bg={color.sunshine}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View>
              <Text style={{ fontFamily: font.monoBold, fontSize: 40, color: color.ink }}>{fans ?? "…"}</Text>
              <Body>fans in your crew</Body>
            </View>
            <Text style={{ fontSize: 48 }}>★</Text>
          </View>
          {fans === 0 ? (
            <View style={{ gap: space(2), marginTop: space(3) }}>
              <Body>No fans yet. Share your Vibe Pass on Stan, or load the demo crowd as fans to try it out.</Body>
              <ChunkyButton
                title="Load demo fans"
                variant="ink"
                small
                loading={busy === "fans"}
                onPress={() =>
                  void run("fans", async () => {
                    const r = await api.creatorDemoFans();
                    loadDna();
                    return `${r.added} demo fans joined your crew.`;
                  })
                }
              />
            </View>
          ) : null}
        </Card>

        {note ? (
          <Card bg={color.white}>
            <Text style={{ fontFamily: font.bold, fontSize: 15, color: color.ink }}>{note}</Text>
          </Card>
        ) : null}

        {/* Live + upcoming events */}
        {events.map((e) => (
          <Animated.View key={e.id} entering={FadeInDown}>
            <Card>
              <View style={{ gap: space(2.5) }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Mono style={{ fontSize: 12 }}>YOUR VIBE LURE</Mono>
                  <View style={{ paddingHorizontal: space(2), paddingVertical: 2, borderRadius: radius.pill, borderWidth: border, borderColor: color.ink, backgroundColor: when(e) === "Live now" ? color.tomato : color.white }}>
                    <Text style={{ fontFamily: font.black, fontSize: 12, color: when(e) === "Live now" ? color.white : color.ink }}>{when(e)}</Text>
                  </View>
                </View>
                <Text style={{ fontFamily: font.black, fontSize: 24, color: color.ink }}>{e.title}</Text>
                {e.place ? <Body muted>{e.place}</Body> : null}
                <Mono>
                  {e.here} here · {e.going} going · {e.photos} 📸 · {e.perkClaims} perks unlocked
                  {e.podRound ? ` · pods round ${e.podRound}` : ""}
                </Mono>
                {e.perkTitle ? <Body style={{ fontSize: 14 }}>🎁 Photo perk: {e.perkTitle}</Body> : null}
                <ChunkyButton
                  title="🎨 Pod time!"
                  loading={busy === `pods${e.id}`}
                  onPress={() =>
                    void run(`pods${e.id}`, async () => {
                      const r = await api.creatorAction(e.id, { action: "pods" });
                      return `🎨 ${r.people} people in ${r.pods} colour pods. Phones are flashing.`;
                    })
                  }
                />
                <View style={{ flexDirection: "row", gap: space(2) }}>
                  <ChunkyButton
                    title="Add demo crowd"
                    variant="paper"
                    small
                    style={{ flex: 1 }}
                    loading={busy === `crowd${e.id}`}
                    onPress={() =>
                      void run(`crowd${e.id}`, async () => {
                        const r = await api.creatorAction(e.id, { action: "crowd" });
                        return `${r.added} demo people checked in.`;
                      })
                    }
                  />
                  <ChunkyButton
                    title="End"
                    variant="paper"
                    small
                    loading={busy === `end${e.id}`}
                    onPress={() =>
                      void run(`end${e.id}`, async () => {
                        await api.creatorAction(e.id, { action: "end" });
                        return `${e.title} ended.`;
                      })
                    }
                  />
                </View>
              </View>
            </Card>
          </Animated.View>
        ))}

        {/* Drop a new event */}
        <Card>
          <View style={{ gap: space(3) }}>
            <Text style={{ fontFamily: font.black, fontSize: 22, color: color.ink }}>Drop a Vibe Lure 🎟️</Text>
            <Field label="What's happening" value={title} onChangeText={setTitle} />
            <Field label="Where" value={place} onChangeText={setPlace} />
            <View style={{ gap: space(1.5) }}>
              <Text style={{ fontFamily: font.bold, fontSize: 14, color: color.ink }}>Starts</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
                {STARTS.map((s) => (
                  <Chip key={s.label} label={s.label} active={startIn === s.min} weight={3} onPress={() => setStartIn(s.min)} />
                ))}
                {LENGTHS.map((l) => (
                  <Chip key={l.label} label={l.label} active={hours === l.h} weight={2} onPress={() => setHours(l.h)} />
                ))}
              </View>
            </View>
            <View style={{ flexDirection: "row" }}>
              <Chip label="Only check in within 1.5 km of Stan HQ" active={pin} weight={1} onPress={() => setPin((x) => !x)} />
            </View>
            <Field label="Photo perk (optional)" placeholder="20% off my course" value={perkTitle} onChangeText={setPerkTitle} />
            <Field
              label="Perk link (your Stan product)"
              placeholder="https://stan.store/you/p/..."
              value={perkUrl}
              onChangeText={setPerkUrl}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
            <ChunkyButton
              title="Drop it & text my fans"
              loading={busy === "drop"}
              disabled={!title.trim()}
              onPress={() =>
                void run("drop", async () => {
                  const url = perkUrl.trim();
                  const r = await api.creatorDrop({
                    title: title.trim(),
                    place: place.trim() || undefined,
                    startInMin: startIn,
                    hours,
                    pinToStanHQ: pin,
                    perkTitle: perkTitle.trim() || undefined,
                    perkUrl: url ? (/^https?:\/\//.test(url) ? url : `https://${url}`) : undefined,
                  });
                  return `Dropped! ${r.fans} fans notified (${r.texted} real texts).`;
                })
              }
            />
          </View>
        </Card>

        {/* Audience DNA */}
        <Card bg={color.paperDeep}>
          <View style={{ gap: space(3) }}>
            <Text style={{ fontFamily: font.black, fontSize: 22, color: color.ink }}>Audience DNA 🧬</Text>
            {dna === undefined ? (
              <View style={{ flexDirection: "row", gap: space(2), alignItems: "center" }}>
                <ActivityIndicator color={color.ink} />
                <Body muted>Reading your crew…</Body>
              </View>
            ) : dna === null ? (
              <Body muted>Needs a few fans with a vibe first.</Body>
            ) : (
              <>
                <Body muted>What {dna.fans} fans are into (aggregates only, never individuals).</Body>
                {dna.top.slice(0, 6).map((t) => (
                  <View key={t.slug} style={{ gap: 4 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Text style={{ fontFamily: font.bold, fontSize: 14, color: color.ink }}>{t.label}</Text>
                      <Mono>{Math.round(t.share * 100)}%</Mono>
                    </View>
                    <View style={{ height: 10, borderRadius: 5, borderWidth: border, borderColor: color.ink, backgroundColor: color.white, overflow: "hidden" }}>
                      <View style={{ width: `${Math.max(4, Math.round(t.share * 100))}%`, height: "100%", backgroundColor: color.tomato }} />
                    </View>
                  </View>
                ))}
                {dna.ideas.length ? <Text style={{ fontFamily: font.black, fontSize: 17, color: color.ink, marginTop: space(2) }}>Launch next on Stan</Text> : null}
                {dna.ideas.slice(0, 3).map((i) => (
                  <View key={i.name} style={{ padding: space(3), borderRadius: radius.md, borderWidth: border, borderColor: color.ink, backgroundColor: color.white, gap: 2 }}>
                    <Text style={{ fontFamily: font.black, fontSize: 15, color: color.ink }}>
                      {i.name} · {i.price}
                    </Text>
                    <Body muted style={{ fontSize: 13 }}>
                      {i.format}. {i.why}
                    </Body>
                  </View>
                ))}
              </>
            )}
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
