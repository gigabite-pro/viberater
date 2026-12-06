// Creator mode: run your community from the phone. The live room is the hub: who's here,
// who's going, bump photos and 20% claims (each number opens the people behind it), and Pod
// time front and centre. Your crew is one tap away, then dropping a new Vibe Lure and your
// Audience DNA. Events you co-host (the stage demo runs Maya's event this way) work the same.
// Your account becomes a creator when you pick "I'm a creator" at sign-in or switch modes on
// the Me tab.
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, Modal, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { OFFER_PERK } from "@viberater/shared";
import { Avatar } from "@/components/avatar";
import { StanleyCard } from "@/components/stanley-card";
import { CountUp, PressTilt } from "@/components/motion";
import { Body, Card, Chip, ChunkyButton, Field, Mono, OfferBadge, Title } from "@/components/ui";
import { api, ApiError, type AudienceDNA, type CreatorEvent, type CrewPerson, type EventPeople } from "@/lib/api";
import { avatarSrc } from "@/lib/avatar";
import { haptic } from "@/lib/haptics";
import { updateSession, useSession } from "@/lib/session";
import { border, color, font, radius, shadowOffset, space } from "@/theme";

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

type StatKind = "here" | "going" | "photos" | "claims";
const STAT_LABEL: Record<StatKind, string> = { here: "Here now", going: "Going", photos: "Bump photos", claims: "Got 20% off" };

const isLive = (e: CreatorEvent) => Date.now() >= new Date(e.startsAt).getTime();

function startsIn(e: CreatorEvent): string {
  const m = Math.round((new Date(e.startsAt).getTime() - Date.now()) / 60_000);
  return m < 60 ? `Starts in ${m} min` : `Starts ${new Date(e.startsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
}

function endsIn(e: CreatorEvent): string {
  const m = Math.max(0, Math.round((new Date(e.endsAt).getTime() - Date.now()) / 60_000));
  if (m < 60) return `ends in ${m} min`;
  const h = Math.floor(m / 60);
  return `ends in ${h}h ${String(m % 60).padStart(2, "0")}m`;
}

export default function Creator() {
  const { session } = useSession();
  const [fans, setFans] = useState<number | null>(null);
  const [crew, setCrew] = useState<CrewPerson[] | null>(null);
  const [events, setEvents] = useState<CreatorEvent[]>([]);
  const [dna, setDna] = useState<AudienceDNA | null | undefined>(undefined);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [crewOpen, setCrewOpen] = useState(false);
  const [statOpen, setStatOpen] = useState<{ event: CreatorEvent; kind: StatKind } | null>(null);
  const [dropOpen, setDropOpen] = useState(false);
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
  const loadCrew = useCallback(() => {
    api
      .creatorFans()
      .then((r) => setCrew(r.fans))
      .catch(() => {});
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
      loadCrew();
      const t = setInterval(() => {
        void load();
        loadCrew();
      }, POLL_MS);
      return () => clearInterval(t);
    }, [load, loadCrew]),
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
      setNote(e instanceof ApiError && e.code === "not_enough_people" ? "Pod time needs at least 2 people checked in." : "That didn't work. Try again?");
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

  function podTime(e: CreatorEvent) {
    void run(`pods${e.id}`, async () => {
      const r = await api.creatorAction(e.id, { action: "pods" });
      return `🎨 ${r.people} people in ${r.pods} colour pods. Their phones are flashing.`;
    });
  }

  function endPodTime(e: CreatorEvent) {
    haptic.warning();
    Alert.alert("End pod time?", "Everyone's phone drops the pod colour screen.", [
      { text: "Keep pods", style: "cancel" },
      {
        text: "End pod time",
        onPress: () =>
          void run(`endpods${e.id}`, async () => {
            await api.creatorAction(e.id, { action: "endpods" });
            return "Pod time ended. Phones are back to normal.";
          }),
      },
    ]);
  }

  function endEvent(e: CreatorEvent) {
    haptic.warning();
    Alert.alert(`End ${e.title}?`, "Check-ins close and it leaves everyone's Events tab.", [
      { text: "Keep it going", style: "cancel" },
      {
        text: "End event",
        style: "destructive",
        onPress: () =>
          void run(`end${e.id}`, async () => {
            await api.creatorAction(e.id, { action: "end" });
            return `${e.title} ended.`;
          }),
      },
    ]);
  }

  const hub = events.find(isLive) ?? events[0] ?? null;
  const others = events.filter((e) => e !== hub);
  const faces = (crew ?? []).filter((p) => p.avatarUrl).slice(0, 5);
  const hereCount = (crew ?? []).filter((p) => p.here).length;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: color.paper }}>
      <ScrollView
        contentContainerStyle={{ padding: space(5), gap: space(5), paddingBottom: space(12) }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              haptic.tap();
              setRefreshing(true);
              await load();
              loadCrew();
              loadDna();
              setRefreshing(false);
            }}
          />
        }
      >
        {/* Header */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
          <Avatar uri={session?.avatarUrl} name={session?.name ?? "You"} size={52} ring={color.tomato} />
          <View style={{ flex: 1 }}>
            <Mono style={{ fontSize: 12 }}>CREATOR MODE</Mono>
            <Title style={{ fontSize: 28, lineHeight: 32 }}>{session?.name?.split(" ")[0] ?? "Your"}&apos;s crew</Title>
          </View>
          <ChunkyButton title="Fan mode" variant="paper" small onPress={() => void switchToFan()} />
        </View>

        {note ? (
          <Animated.View entering={FadeIn}>
            <Card bg={color.white}>
              <Text style={{ fontFamily: font.bold, fontSize: 15, color: color.ink }}>{note}</Text>
            </Card>
          </Animated.View>
        ) : null}

        {/* The live room */}
        {hub ? (
          <LiveHub
            event={hub}
            busy={busy}
            onStat={(kind) => {
              haptic.select();
              setStatOpen({ event: hub, kind });
            }}
            onPods={() => podTime(hub)}
            onEndPods={() => endPodTime(hub)}
            onEnd={() => endEvent(hub)}
          />
        ) : (
          <Card bg={color.ink}>
            <View style={{ gap: space(3) }}>
              <Mono style={{ fontSize: 12, color: color.sunshine }}>NOTHING LIVE</Mono>
              <Text style={{ fontFamily: font.black, fontSize: 26, color: color.paper }}>Go live and your crew gets a text.</Text>
              <Body style={{ color: color.paper, opacity: 0.8 }}>
                Drop a Vibe Lure below: people check in, bump, snap a pic, and you run Pod time from here.
              </Body>
              <ChunkyButton title="Drop a Vibe Lure" variant="sunshine" onPress={() => setDropOpen(true)} />
            </View>
          </Card>
        )}

        {others.map((e) => (
          <Animated.View key={e.id} entering={FadeInDown}>
            <PressTilt onPress={() => setStatOpen({ event: e, kind: "going" })} max={5}>
              <Card>
                <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Mono style={{ fontSize: 11 }}>{isLive(e) ? "ALSO LIVE" : startsIn(e).toUpperCase()}</Mono>
                    <Text style={{ fontFamily: font.black, fontSize: 18, color: color.ink }} numberOfLines={1}>
                      {e.title}
                    </Text>
                    <Body muted style={{ fontSize: 13 }}>
                      {e.going} going · {e.here} here
                    </Body>
                  </View>
                  <Text style={{ fontFamily: font.black, fontSize: 20, color: color.ink }}>›</Text>
                </View>
              </Card>
            </PressTilt>
          </Animated.View>
        ))}

        {/* Your crew */}
        <PressTilt
          max={5}
          onPress={() => {
            haptic.select();
            loadCrew();
            setCrewOpen(true);
          }}
        >
          <Card bg={color.sunshine}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
              <View style={{ flex: 1 }}>
                {fans === null ? (
                  <Text style={{ fontFamily: font.monoBold, fontSize: 40, color: color.ink }}>…</Text>
                ) : (
                  <CountUp value={fans} style={{ fontFamily: font.monoBold, fontSize: 40, color: color.ink }} />
                )}
                <Body>fans in your crew{hereCount ? ` · ${hereCount} here now` : ""}</Body>
              </View>
              <View style={{ alignItems: "flex-end", gap: space(2) }}>
                <View style={{ flexDirection: "row" }}>
                  {faces.map((p, i) => (
                    <Avatar key={p.id} uri={p.avatarUrl} name={p.name} size={34} style={{ marginLeft: i ? -12 : 0 }} />
                  ))}
                </View>
                <Text style={{ fontFamily: font.black, fontSize: 14, color: color.ink }}>See your crew ›</Text>
              </View>
            </View>
            {fans === 0 ? <Body style={{ marginTop: space(3) }}>No fans yet. Share your Vibe Pass on Stan and they’ll show up here.</Body> : null}
          </Card>
        </PressTilt>

        {/* Drop a new event */}
        {hub && !dropOpen ? (
          <ChunkyButton title="Drop another Vibe Lure 🎟️" variant="paper" onPress={() => setDropOpen(true)} />
        ) : dropOpen || !hub ? (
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
              <Field label="Member perk (fans unlock it by joining + checking in)" placeholder={OFFER_PERK} value={perkTitle} onChangeText={setPerkTitle} />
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
                    setDropOpen(false);
                    return `Dropped! ${r.fans} fans notified (${r.texted} texts sent).`;
                  })
                }
              />
            </View>
          </Card>
        ) : null}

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

        <StanleyCard />
      </ScrollView>

      <CrewSheet open={crewOpen} people={crew} onClose={() => setCrewOpen(false)} />
      <StatSheet target={statOpen} onClose={() => setStatOpen(null)} />
    </SafeAreaView>
  );
}

/** The live room: big dark card, four tappable stats, Pod time front and centre. */
function LiveHub({
  event: e,
  busy,
  onStat,
  onPods,
  onEndPods,
  onEnd,
}: {
  event: CreatorEvent;
  busy: string | null;
  onStat: (kind: StatKind) => void;
  onPods: () => void;
  onEndPods: () => void;
  onEnd: () => void;
}) {
  const live = isLive(e);
  const stats: { kind: StatKind; value: number; label: string }[] = [
    { kind: "here", value: e.here, label: "here now" },
    { kind: "going", value: e.going, label: "going" },
    { kind: "photos", value: e.photos, label: "📸 photos" },
    { kind: "claims", value: e.perkClaims, label: "got 20% off" },
  ];
  return (
    <Animated.View entering={FadeInDown.springify().damping(15)}>
      <View style={{ paddingRight: shadowOffset, paddingBottom: shadowOffset }}>
        <View style={{ position: "absolute", left: shadowOffset, top: shadowOffset, right: 0, bottom: 0, borderRadius: radius.lg, backgroundColor: color.tomato }} />
        <View style={{ borderRadius: radius.lg, borderWidth: border, borderColor: color.ink, backgroundColor: color.ink, padding: space(4), gap: space(4) }}>
          {/* status row */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: space(2.5), paddingVertical: 3, borderRadius: radius.pill, backgroundColor: live ? color.tomato : color.paper }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: live ? color.white : color.tomato }} />
              <Text style={{ fontFamily: font.black, fontSize: 12, color: live ? color.white : color.ink }}>{live ? "LIVE" : "UPCOMING"}</Text>
            </View>
            <Mono style={{ color: color.paper, opacity: 0.75, fontSize: 12 }}>{live ? endsIn(e) : startsIn(e)}</Mono>
          </View>

          {/* title */}
          <View style={{ gap: space(1) }}>
            <Text style={{ fontFamily: font.black, fontSize: 28, lineHeight: 31, color: color.paper, letterSpacing: -0.5 }}>{e.title}</Text>
            <Body style={{ color: color.paper, opacity: 0.75, fontSize: 14 }}>
              {[e.place, e.hostName ? `${e.hostName.split(" ")[0]}'s event · you're co-hosting` : null].filter(Boolean).join(" · ")}
            </Body>
          </View>

          {/* tappable stats */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2.5) }}>
            {stats.map((s) => (
              <Pressable
                key={s.kind}
                accessibilityRole="button"
                accessibilityLabel={`${s.value} ${s.label}`}
                onPress={() => onStat(s.kind)}
                style={({ pressed }) => ({
                  flexGrow: 1,
                  flexBasis: "45%",
                  padding: space(3),
                  borderRadius: radius.md,
                  borderWidth: border,
                  borderColor: color.paper,
                  backgroundColor: pressed ? "rgba(250,247,240,0.16)" : "rgba(250,247,240,0.07)",
                  transform: [{ scale: pressed ? 0.97 : 1 }],
                })}
              >
                <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
                  <CountUp value={s.value} style={{ fontFamily: font.monoBold, fontSize: 30, color: s.kind === "here" ? color.sunshine : color.paper }} />
                  <Text style={{ fontFamily: font.black, fontSize: 16, color: color.paper, opacity: 0.6 }}>›</Text>
                </View>
                <Text style={{ fontFamily: font.bold, fontSize: 13, color: color.paper, opacity: 0.85 }}>{s.label}</Text>
              </Pressable>
            ))}
          </View>

          {e.perkTitle ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: space(2), flexWrap: "wrap" }}>
              <OfferBadge />
              <Text style={{ fontFamily: font.medium, fontSize: 13, color: color.paper, opacity: 0.8, flexShrink: 1 }}>
                {e.perkTitle === OFFER_PERK ? "unlocks when members check in" : e.perkTitle}
              </Text>
            </View>
          ) : null}

          {/* Pod time */}
          <View style={{ gap: space(1.5) }}>
            <View style={{ flexDirection: "row", gap: space(2.5) }}>
              <ChunkyButton
                title={e.podActive ? "🎨 New round" : "🎨 Pod time!"}
                variant="sunshine"
                style={{ flex: 1 }}
                loading={busy === `pods${e.id}`}
                disabled={!live || e.here < 2}
                onPress={onPods}
              />
              {e.podActive ? (
                <ChunkyButton title="⏹ End pods" variant="paper" style={{ flex: 1 }} loading={busy === `endpods${e.id}`} onPress={onEndPods} />
              ) : null}
            </View>
            <Text style={{ fontFamily: font.medium, fontSize: 12, color: color.paper, opacity: 0.7, textAlign: "center" }}>
              {!live
                ? "Pod time opens once the event is live."
                : e.here < 2
                  ? "Needs 2+ people checked in."
                  : e.podActive
                    ? `Round ${e.podRound ?? 1} is live. New round reshuffles; End pods clears everyone's screen.`
                    : e.podRound
                    ? `Round ${e.podRound} ended. Tap to start a new round.`
                    : `Splits the ${e.here} people here into colour pods and flashes their phones.`}
            </Text>
          </View>
          <ChunkyButton title="End event" variant="paper" small loading={busy === `end${e.id}`} onPress={onEnd} />
        </View>
      </View>
    </Animated.View>
  );
}

/** A page sheet with a chunky title bar. */
function Sheet({ open, title, sub, onClose, children }: { open: boolean; title: string; sub?: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: color.paper }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space(3), padding: space(5), paddingBottom: space(3) }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: font.black, fontSize: 26, color: color.ink, letterSpacing: -0.4 }} numberOfLines={1}>
              {title}
            </Text>
            {sub ? <Mono style={{ fontSize: 12 }}>{sub}</Mono> : null}
          </View>
          <ChunkyButton title="Done" variant="paper" small onPress={onClose} />
        </View>
        {children}
      </View>
    </Modal>
  );
}

function PersonRow({ p }: { p: CrewPerson }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(2.5), borderBottomWidth: 1, borderColor: color.paperDeep }}>
      <Avatar uri={p.avatarUrl} name={p.name} size={46} ring={p.here ? color.tomato : undefined} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
          <Text style={{ fontFamily: font.black, fontSize: 17, color: color.ink }} numberOfLines={1}>
            {p.name}
          </Text>
          {p.here ? (
            <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: radius.pill, backgroundColor: color.tomato }}>
              <Text style={{ fontFamily: font.monoBold, fontSize: 10, color: color.white }}>HERE</Text>
            </View>
          ) : null}
        </View>
        {p.tags.length ? (
          <Text style={{ fontFamily: font.medium, fontSize: 13, color: color.greyDeep }} numberOfLines={1}>
            {p.tags.join(" · ")}
          </Text>
        ) : (
          <Mono style={{ fontSize: 12 }}>@{p.username}</Mono>
        )}
      </View>
    </View>
  );
}

function CrewSheet({ open, people, onClose }: { open: boolean; people: CrewPerson[] | null; onClose: () => void }) {
  const [onlyHere, setOnlyHere] = useState(false);
  const list = (people ?? []).filter((p) => !onlyHere || p.here);
  const here = (people ?? []).filter((p) => p.here).length;
  return (
    <Sheet open={open} title="Your crew" sub={people ? `${people.length} FANS · ${here} HERE NOW` : undefined} onClose={onClose}>
      <View style={{ flexDirection: "row", gap: space(2), paddingHorizontal: space(5), paddingBottom: space(2) }}>
        <Chip label="Everyone" active={!onlyHere} weight={3} onPress={() => setOnlyHere(false)} />
        <Chip label={`Here now · ${here}`} active={onlyHere} weight={3} onPress={() => setOnlyHere(true)} />
      </View>
      {people === null ? (
        <ActivityIndicator style={{ marginTop: space(10) }} color={color.ink} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: space(5), paddingBottom: space(12) }}>
          {list.length ? list.map((p) => <PersonRow key={p.id} p={p} />) : <Body muted style={{ marginTop: space(6), textAlign: "center" }}>Nobody here yet.</Body>}
        </ScrollView>
      )}
    </Sheet>
  );
}

function StatSheet({ target, onClose }: { target: { event: CreatorEvent; kind: StatKind } | null; onClose: () => void }) {
  const [picked, setPicked] = useState<StatKind | null>(null);
  const [data, setData] = useState<{ id: string; people: EventPeople } | null>(null);
  const eventId = target?.event.id ?? null;
  // The tapped stat until you pick another tab.
  const kind: StatKind = picked ?? target?.kind ?? "here";
  const people = data && data.id === eventId ? data.people : null;

  // Refresh while open (people keep checking in).
  useEffect(() => {
    if (!eventId) return;
    let alive = true;
    const get = () =>
      api
        .creatorEventPeople(eventId)
        .then((d) => {
          if (alive) setData({ id: eventId, people: d });
        })
        .catch(() => {});
    void get();
    const t = setInterval(get, POLL_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [eventId]);

  const close = () => {
    setPicked(null);
    onClose();
  };
  const counts: Record<StatKind, number> = {
    here: people?.here.length ?? 0,
    going: people?.going.length ?? 0,
    photos: people?.photos.length ?? 0,
    claims: people?.claims.length ?? 0,
  };
  return (
    <Sheet open={target !== null} title={target?.event.title ?? ""} sub={target ? STAT_LABEL[kind].toUpperCase() : undefined} onClose={close}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space(2), paddingHorizontal: space(5), paddingBottom: space(2) }}>
        {(Object.keys(STAT_LABEL) as StatKind[]).map((k) => (
          <Chip key={k} label={`${STAT_LABEL[k]}${people ? ` · ${counts[k]}` : ""}`} active={kind === k} weight={3} onPress={() => setPicked(k)} />
        ))}
      </ScrollView>
      {people === null ? (
        <ActivityIndicator style={{ marginTop: space(10) }} color={color.ink} />
      ) : kind === "photos" ? (
        <ScrollView contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: space(3), padding: space(5), paddingBottom: space(12) }}>
          {people.photos.length ? (
            people.photos.map((ph, i) => {
              const uri = avatarSrc(ph.url);
              return (
                <View
                  key={`${ph.url}${i}`}
                  style={{ width: "47%", backgroundColor: color.white, padding: space(2), paddingBottom: space(3), borderWidth: border, borderColor: color.ink, transform: [{ rotate: i % 2 ? "1.5deg" : "-1.5deg" }] }}
                >
                  {uri ? <Image source={{ uri }} style={{ width: "100%", aspectRatio: 1, backgroundColor: color.paperDeep }} /> : null}
                  <Text style={{ fontFamily: font.bold, fontSize: 13, color: color.ink, marginTop: space(1.5) }} numberOfLines={1}>
                    {ph.names[0]} + {ph.names[1]}
                  </Text>
                </View>
              );
            })
          ) : (
            <Body muted style={{ marginTop: space(6), textAlign: "center", flex: 1 }}>No bump photos yet.</Body>
          )}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: space(5), paddingBottom: space(12) }}>
          {people[kind].length ? (
            people[kind].map((p) => <PersonRow key={p.id} p={p} />)
          ) : (
            <Body muted style={{ marginTop: space(6), textAlign: "center" }}>
              {kind === "here" ? "Nobody checked in yet." : kind === "claims" ? "No one has claimed the 20% yet." : "Nobody yet."}
            </Body>
          )}
        </ScrollView>
      )}
    </Sheet>
  );
}
