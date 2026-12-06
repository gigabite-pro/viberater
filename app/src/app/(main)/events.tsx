// Events: creators drop "Vibe Lures" (IRL events). Check in when you're there, and the vibe
// radar shows who else is here and exactly what you share ("shares your vibe on Past Lives").
// Shared ITEMS arrive as indexes into my own uploaded list and are named only on this phone.
import * as Location from "expo-location";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, LinearTransition } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { interestLabel, isInterestSlug, OFFER_BADGE, OFFER_PERK } from "@viberater/shared";
import { Avatar } from "@/components/avatar";
import { BeaconOverlay } from "@/components/beacon-overlay";
import { holdUpPodColor, PodOverlay } from "@/components/pod-overlay";
import { Body, Card, ChunkyButton, Mono, OfferBadge, Title } from "@/components/ui";
import { api, ApiError, type MyPod, type RadarPerson, type VibeEvent } from "@/lib/api";
import { SIMULATED_ITEM_NAMES } from "@/lib/demo-sources";
import { haptic } from "@/lib/haptics";
import { useSession } from "@/lib/session";
import { border, color, font, heatColor, radius, space } from "@/theme";

const POLL_MS = 5000;
/** Not checked in anywhere: the list rarely changes, so poll every other tick (10s). */
const IDLE_EVERY = 2;

function timeLabel(e: VibeEvent): string {
  const start = new Date(e.startsAt).getTime();
  const end = new Date(e.endsAt).getTime();
  const now = Date.now();
  if (now >= end) return "Ended";
  if (now >= start) return "Live now";
  const mins = Math.round((start - now) / 60_000);
  return mins < 60 ? `In ${mins} min` : new Date(start).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export default function Events() {
  const { session } = useSession();
  const [events, setEvents] = useState<VibeEvent[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [demoNames, setDemoNames] = useState<string[] | null>(null);
  const seen = useRef(new Map<string, Set<string>>());
  const inRoom = useRef(false);
  const ticks = useRef(0);

  useEffect(() => {
    api
      .me()
      .then((m) => setDemoNames(m.simulateExtras && m.demoItemNames?.length ? m.demoItemNames : null))
      .catch(() => {});
  }, []);
  const myItems = demoNames ?? (session?.items.length ? session.items : SIMULATED_ITEM_NAMES);

  const [pod, setPod] = useState<MyPod | null>(null);
  const load = useCallback(async () => {
    api
      .pods()
      .then((r) => setPod(r.pod))
      .catch(() => {});
    try {
      const { events: list } = await api.events();
      // Someone new walked in who really vibes with me: one strong thump.
      for (const e of list) {
        if (!e.checkedIn) continue;
        const before = seen.current.get(e.id);
        const ids = new Set(e.people.map((p) => p.id));
        if (before && e.people.some((p) => !before.has(p.id) && p.score >= 70)) haptic.hot();
        seen.current.set(e.id, ids);
      }
      inRoom.current = list.some((e) => e.checkedIn);
      setEvents(list);
    } catch {
      // keep the last good list; the next poll retries
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      const t = setInterval(() => {
        if (inRoom.current || ++ticks.current % IDLE_EVERY === 0) void load();
      }, POLL_MS);
      return () => clearInterval(t);
    }, [load]),
  );

  // While I'm checked in somewhere, share my spot (same-event people only) so they can find me.
  const checkedIn = Boolean(events?.some((e) => e.checkedIn));
  useEffect(() => {
    if (!checkedIn) return;
    let sub: Location.LocationSubscription | null = null;
    let last = 0;
    (async () => {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== "granted") return;
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: 10_000, distanceInterval: 5 }, (l) => {
        if (Date.now() - last < 10_000) return;
        last = Date.now();
        api.findPing({ lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy ?? null }).catch(() => {});
      });
    })();
    return () => sub?.remove();
  }, [checkedIn]);

  async function checkIn(e: VibeEvent) {
    setBusy(e.id);
    setError(null);
    try {
      let at: { lat: number; lng: number } | undefined;
      if (e.pinned) {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === "granted") {
          const pos =
            (await Location.getLastKnownPositionAsync({ maxAge: 120_000 })) ??
            (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
          at = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        }
      }
      const res = await api.checkIn(e.id, at);
      seen.current.set(e.id, new Set(res.people.map((p) => p.id)));
      if ((res.people.find((p) => !p.friend) ?? res.people[0])?.score >= 70) void haptic.celebrate();
      else haptic.success();
      await load();
    } catch (err) {
      const code = err instanceof ApiError ? err.code : "";
      if (code.startsWith("too_far:")) {
        const km = Number(code.split(":")[1]) / 1000;
        setError(`You're ${km.toFixed(1)} km away. Check in when you get there.`);
        haptic.warning();
      } else {
        setError("Couldn't check you in. Try again?");
        haptic.error();
      }
    } finally {
      setBusy(null);
    }
  }

  function sharedLine(p: RadarPerson): string {
    const item = p.sharedIdx.map((i) => myItems[i]).find(Boolean);
    if (item) return `shares your vibe on ${item}`;
    const tag = p.sharedInterests.find(isInterestSlug);
    if (tag) return `shares your vibe on ${interestLabel(tag).toLowerCase()}`;
    return "same energy, different corners";
  }

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: color.paper }}>
      <BeaconOverlay />
      <PodOverlay />
      <ScrollView
        contentContainerStyle={{ padding: space(5), gap: space(5), paddingBottom: space(10) }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={{ gap: space(1) }}>
          <Title>Events</Title>
          <Body muted>Check in when you get there. We&apos;ll tell you who here shares your vibe.</Body>
        </View>

        {events === null ? <Body muted>Loading…</Body> : null}
        {events?.length === 0 ? (
          <Card bg={color.paperDeep}>
            <Body>No events yet. When a creator you follow drops one, you&apos;ll get a text.</Body>
          </Card>
        ) : null}
        {error ? <Text style={{ fontFamily: font.bold, color: color.tomatoDeep, fontSize: 15 }}>{error}</Text> : null}

        {events?.map((e) => (
          <Animated.View key={e.id} entering={FadeInDown} layout={LinearTransition} style={{ gap: space(3) }}>
            <Card bg={e.checkedIn ? color.sunshine : color.white}>
              <View style={{ gap: space(2) }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Mono style={{ fontSize: 12, color: color.ink }}>{e.creatorName.toUpperCase()}&apos;S VIBE LURE</Mono>
                  <View
                    style={{
                      paddingHorizontal: space(2),
                      paddingVertical: 2,
                      borderRadius: radius.pill,
                      borderWidth: border,
                      borderColor: color.ink,
                      backgroundColor: timeLabel(e) === "Live now" ? color.tomato : color.white,
                    }}
                  >
                    <Text style={{ fontFamily: font.black, fontSize: 12, color: timeLabel(e) === "Live now" ? color.white : color.ink }}>
                      {timeLabel(e)}
                    </Text>
                  </View>
                </View>
                <Text style={{ fontFamily: font.black, fontSize: 26, color: color.ink, letterSpacing: -0.5 }}>{e.title}</Text>
                {e.place ? <Body>{e.place}</Body> : null}
                <Mono>
                  {e.here} here{e.going && e.going > e.here ? ` · ${e.going} going` : ""}
                </Mono>
                {e.perk && !e.checkedIn && !e.ticket ? <OfferBadge /> : null}
                {e.ticket && !e.checkedIn ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: space(3),
                      padding: space(3),
                      borderRadius: radius.md,
                      borderWidth: border,
                      borderColor: color.ink,
                      borderStyle: "dashed",
                      backgroundColor: color.sunshine,
                    }}
                  >
                    <Text style={{ fontSize: 30 }}>🎟️</Text>
                    <View style={{ flex: 1 }}>
                      <Mono style={{ fontSize: 12 }}>TICKET #{String(e.ticket).padStart(3, "0")}</Mono>
                      <Text style={{ fontFamily: font.black, fontSize: 16, color: color.ink }}>You&apos;re on the list. Check in when you arrive.</Text>
                      {e.perk ? <Text style={{ fontFamily: font.bold, fontSize: 14, color: color.ink, marginTop: 2 }}>{OFFER_BADGE}</Text> : null}
                    </View>
                  </View>
                ) : null}
                {!e.checkedIn ? (
                  <ChunkyButton title={busy === e.id ? "Checking you in…" : "I'm here"} loading={busy === e.id} onPress={() => void checkIn(e)} />
                ) : (
                  <View style={{ gap: space(2) }}>
                    <Text style={{ fontFamily: font.black, fontSize: 15, color: color.ink }}>✓ You&apos;re checked in</Text>
                    {e.perk ? (
                      <View
                        style={{
                          gap: 2,
                          padding: space(3),
                          borderRadius: radius.md,
                          borderWidth: border,
                          borderColor: color.ink,
                          borderStyle: "dashed",
                          backgroundColor: color.white,
                        }}
                      >
                        <Mono style={{ fontSize: 12 }}>🎟️ UNLOCKED · VIBE-RATER MEMBER</Mono>
                        <Text style={{ fontFamily: font.black, fontSize: 20, color: color.ink }}>
                          {e.perk === OFFER_PERK ? `20% off at ${e.title}` : e.perk}
                        </Text>
                        <Body muted style={{ fontSize: 14 }}>Show this screen at the door. Bump someone + snap a pic for a warm intro.</Body>
                      </View>
                    ) : null}
                  </View>
                )}
              </View>
            </Card>

            {e.checkedIn && pod && pod.event === e.title ? (
              <Card bg={pod.color.hex}>
                <View style={{ gap: space(2) }}>
                  <Mono style={{ fontSize: 12, color: ["black", "purple", "brown"].includes(pod.color.key) ? color.white : color.ink }}>
                    🎨 YOUR POD · ROUND {pod.round}
                  </Mono>
                  <Text
                    style={{
                      fontFamily: font.black,
                      fontSize: 24,
                      color: ["black", "purple", "brown"].includes(pod.color.key) ? color.white : color.ink,
                    }}
                  >
                    {pod.color.emoji} {pod.color.name}
                    {pod.topic ? ` · ${pod.topic}` : ""}
                  </Text>
                  <View style={{ flexDirection: "row", gap: space(2) }}>
                    {pod.members.map((m) => (
                      <View key={m.id} style={{ alignItems: "center" }}>
                        <Avatar uri={m.avatarUrl} name={m.name} size={40} ring={color.white} />
                        <Text style={{ fontFamily: font.bold, fontSize: 12, color: ["black", "purple", "brown"].includes(pod.color.key) ? color.white : color.ink }}>{m.name}</Text>
                      </View>
                    ))}
                  </View>
                  <ChunkyButton title="Hold up my colour" variant="ink" small onPress={() => holdUpPodColor(pod)} />
                </View>
              </Card>
            ) : null}
            {e.checkedIn ? (
              <View style={{ gap: space(3) }}>
                {e.people.length === 0 ? <Body muted>Nobody else yet. You&apos;re early, that&apos;s a vibe.</Body> : null}
                {(() => {
                  // The headline is the best NEW person here (friends you already have).
                  const top = e.people.find((p) => !p.friend) ?? e.people[0];
                  return top ? (
                    <Animated.View entering={FadeIn}>
                      <Card bg={color.ink}>
                        <Text style={{ fontFamily: font.black, fontSize: 20, color: color.paper, lineHeight: 26 }}>
                          👀 Someone here {sharedLine(top)}
                        </Text>
                        <Body style={{ color: color.paper, marginTop: space(1) }}>
                          {top.name} · {top.score}% vibe. Go find them and bump.
                        </Body>
                      </Card>
                    </Animated.View>
                  ) : null;
                })()}
                {e.people.map((p) => (
                  <Animated.View key={p.id} entering={FadeInDown} layout={LinearTransition}>
                    <Card>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
                        <Avatar uri={p.avatarUrl} name={p.name} size={52} />
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={{ fontFamily: font.black, fontSize: 18, color: color.ink }}>
                            {p.name}
                            {p.friend ? <Text style={{ fontFamily: font.bold, fontSize: 13, color: color.greyDeep }}>  · already connected</Text> : null}
                          </Text>
                          <Body muted style={{ fontSize: 14 }}>{sharedLine(p)}</Body>
                        </View>
                        <View
                          style={{
                            width: 50,
                            height: 50,
                            borderRadius: 25,
                            borderWidth: border,
                            borderColor: color.ink,
                            backgroundColor: heatColor(p.score),
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Text style={{ fontFamily: font.monoBold, fontSize: 16, color: p.score >= 75 ? color.white : color.ink }}>{p.score}</Text>
                        </View>
                      </View>
                      {!p.friend ? (
                        <View style={{ flexDirection: "row", gap: space(2), marginTop: space(3) }}>
                          <ChunkyButton
                            title={`Find ${p.name}`}
                            variant="sunshine"
                            small
                            style={{ flex: 1 }}
                            onPress={() =>
                              router.push({
                                pathname: "/find/[id]",
                                params: { id: p.id, u: p.username, name: p.name, avatar: p.avatarUrl ?? "", score: String(p.score), shared: sharedLine(p) },
                              })
                            }
                          />
                          <ChunkyButton title="Bump" variant="paper" small style={{ flex: 1 }} onPress={() => router.navigate("/bump")} />
                        </View>
                      ) : null}
                    </Card>
                  </Animated.View>
                ))}
              </View>
            ) : null}
          </Animated.View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
