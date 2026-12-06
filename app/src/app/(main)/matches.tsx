// "Through your people": a drifting preview of your people graph (tap it for the full-screen
// map in app/graph.tsx), your friends, and blurred 2nd-degree match cards. "Ask X to vouch" texts the bridge; when
// they reply YES the card unblurs live (polling now; Supabase Realtime later).
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Image, Modal, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, LinearTransition, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import type { SecondDegreeMatch } from "@viberater/shared";
import { Avatar } from "@/components/avatar";
import { PairMoment } from "@/components/bump-fx";
import { Constellation } from "@/components/constellation";
import { PressTilt, ScoreRing } from "@/components/motion";
import { Puck } from "@/components/puck";
import { FriendDetail, VouchButton } from "@/components/people-rows";
import { Body, Card, ChunkyButton, Title } from "@/components/ui";
import { avatarSrc } from "@/lib/avatar";
import { api } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { useSession } from "@/lib/session";
import { isRevealed, type Shared, usePeople } from "@/lib/use-people";
import { useScreenFocused } from "@/lib/use-screen-focused";
import { border, color, font, heatColor, radius, shadowOffset, space } from "@/theme";

type Filter = "all" | "hot" | "waiting" | "met";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "hot", label: "Hot 75+" },
  { key: "waiting", label: "Waiting" },
  { key: "met", label: "Met" },
];

const revealedState = isRevealed;

export default function Matches() {
  const { session } = useSession();
  const focused = useScreenFocused();
  // Mount the 3D preview a beat after the screen opens, so the list shows first.
  const [glReady, setGlReady] = useState(false);
  useFocusEffect(
    useCallback(() => {
      const t = setTimeout(() => setGlReady(true), 450);
      return () => {
        clearTimeout(t);
        setGlReady(false);
      };
    }, []),
  );
  const [celebrate, setCelebrate] = useState<SecondDegreeMatch | null>(null);
  const { friends, matches, requesting, load, decode, requestIntro } = usePeople({
    onUnblur: (m) => {
      setCelebrate(m);
      void haptic.celebrate();
      if (m.score >= 75) setTimeout(haptic.hot, 650);
    },
  });
  const [refreshing, setRefreshing] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");

  const list = (matches ?? []).filter((m) =>
    filter === "hot" ? m.score >= 75 : filter === "waiting" ? m.introState === "PENDING_BRIDGE" : filter === "met" ? revealedState(m) : true,
  );
  const selFriend = friends.find((f) => f.id === selectedId) ?? null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.paper }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ padding: space(6), paddingTop: space(3), gap: space(5) }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              haptic.tap();
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={{ gap: space(1.5) }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontFamily: font.black, fontSize: 30, color: color.ink, letterSpacing: -0.6 }}>Your people</Text>
            {matches ? (
              <View style={{ paddingHorizontal: space(3), paddingVertical: space(1), borderRadius: radius.pill, borderWidth: border, borderColor: color.ink, backgroundColor: color.sunshine }}>
                <Text style={{ fontFamily: font.monoBold, fontSize: 12, color: color.ink }}>{matches.length} TO MEET</Text>
              </View>
            ) : null}
          </View>
          <Body muted>Friends of friends you’d click with. Names stay hidden until someone you know vouches.</Body>
        </View>

        {matches === null ? (
          <View style={{ gap: space(3) }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
              <ActivityIndicator color={color.ink} />
              <Text style={{ fontFamily: font.bold, fontSize: 15, color: color.ink }}>Finding your people…</Text>
            </View>
            {friends.length === 0 ? <SkeletonCard height={150} /> : null}
          </View>
        ) : null}

        {friends.length > 0 ? (
          <PressTilt
            max={5}
            onPress={() => {
              haptic.tap();
              router.push("/graph");
            }}
          >
            <Card bg={color.paperDeep} style={{ marginHorizontal: -space(1) }}>
              <View style={{ margin: -space(4) }}>
                {focused && glReady && !celebrate ? (
                  <Constellation friends={friends} matches={matches ?? []} mode="preview" height={190} />
                ) : (
                  // Instant stand-in while the 3D canvas spins up (GL init takes a moment).
                  <View style={{ height: 190, alignItems: "center", justifyContent: "center" }}>
                    <View style={{ flexDirection: "row" }}>
                      {friends.slice(0, 6).map((f, i) => (
                        <View key={f.id} style={{ marginLeft: i === 0 ? 0 : -14 }}>
                          <Avatar uri={f.avatarUrl} name={f.name} size={52} ring={color.white} />
                        </View>
                      ))}
                    </View>
                  </View>
                )}
                <View style={{ flexDirection: "row", alignItems: "center", gap: space(3), borderTopWidth: border, borderColor: color.ink, backgroundColor: color.white, paddingHorizontal: space(4), paddingVertical: space(3) }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontFamily: font.black, fontSize: 17, color: color.ink }}>Your map</Text>
                    <Text style={{ fontFamily: font.mono, fontSize: 12, color: color.greyDeep }}>
                      {friends.length} friends · {matches?.length ?? 0} people through them
                    </Text>
                  </View>
                  <View style={{ paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: radius.pill, borderWidth: border, borderColor: color.ink, backgroundColor: color.tomato }}>
                    <Text style={{ fontFamily: font.black, fontSize: 13, color: color.white }}>Open map ↗</Text>
                  </View>
                </View>
              </View>
            </Card>
          </PressTilt>
        ) : null}

        {friends.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space(6) }} contentContainerStyle={{ paddingHorizontal: space(6), gap: space(3) }}>
            {friends.map((f) => (
              <Pressable
                key={f.id}
                onPress={() => {
                  haptic.select();
                  setSelectedId(selectedId === f.id ? null : f.id);
                }}
                style={{ alignItems: "center", gap: space(1), width: 68 }}
              >
                <View>
                  <Avatar uri={f.avatarUrl} name={f.name} size={58} ring={selectedId === f.id ? color.tomato : typeof f.score === "number" ? heatColor(f.score) : undefined} />
                  {f.photoUrl ? (
                    <View style={{ position: "absolute", left: -4, top: -4, width: 22, height: 22, borderRadius: 11, borderWidth: border, borderColor: color.ink, backgroundColor: color.sunshine, alignItems: "center", justifyContent: "center" }}>
                      <Text style={{ fontSize: 11 }}>📸</Text>
                    </View>
                  ) : null}
                  {typeof f.score === "number" ? (
                    <View style={{ position: "absolute", right: -4, bottom: -2, paddingHorizontal: 5, borderRadius: radius.pill, borderWidth: border, borderColor: color.ink, backgroundColor: color.white }}>
                      <Text style={{ fontFamily: font.monoBold, fontSize: 11, color: color.ink }}>{f.score}</Text>
                    </View>
                  ) : null}
                </View>
                <Text numberOfLines={1} style={{ fontFamily: font.bold, fontSize: 13, color: color.ink }}>{f.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {selFriend ? (
          <Animated.View key={selFriend.id} entering={FadeInDown.springify().damping(15)}>
            <Card>
              <View style={{ gap: space(3) }}>
                <FriendDetail friend={selFriend} shared={decode(selFriend)} />
                <ChunkyButton
                  title={`See ${selFriend.name}’s people on the map`}
                  variant="paper"
                  small
                  onPress={() => router.push({ pathname: "/graph", params: { focus: selFriend.id } })}
                />
                <Pressable
                  disabled={disconnecting}
                  onPress={() => {
                    haptic.select();
                    const them = selFriend;
                    Alert.alert(
                      `Disconnect from ${them.name}?`,
                      `You’ll stop seeing each other’s people${them.photoUrl ? ", and your bump photo together is deleted" : ""}. You can bump again any time.`,
                      [
                        { text: "Cancel", style: "cancel" },
                        {
                          text: "Disconnect",
                          style: "destructive",
                          onPress: async () => {
                            setDisconnecting(true);
                            try {
                              await api.disconnect(them.id);
                              haptic.success();
                              setSelectedId(null);
                              await load();
                            } catch {
                              haptic.error();
                              Alert.alert("Couldn’t disconnect", "Check your connection and try again.");
                            } finally {
                              setDisconnecting(false);
                            }
                          },
                        },
                      ],
                    );
                  }}
                  style={{ alignSelf: "center", padding: space(2) }}
                >
                  <Text style={{ fontFamily: font.bold, fontSize: 14, color: color.tomatoDeep, opacity: disconnecting ? 0.5 : 1 }}>
                    {disconnecting ? "Disconnecting…" : `Disconnect from ${selFriend.name}`}
                  </Text>
                </Pressable>
              </View>
            </Card>
          </Animated.View>
        ) : null}

        {(() => {
          const f = friends.find((x) => x.id === selectedId);
          const src = avatarSrc(f?.photoUrl);
          return f && src ? (
            <Animated.View entering={FadeInDown} style={{ alignItems: "center", gap: space(2) }}>
              <View style={{ backgroundColor: color.white, padding: space(2.5), paddingBottom: space(7), borderWidth: border, borderColor: color.ink, transform: [{ rotate: "-2deg" }] }}>
                <Image source={{ uri: src }} style={{ width: 200, height: 200 }} />
              </View>
              <Body muted>You + {f.name}{f.photoPlace ? ` · ${f.photoPlace}` : ""}</Body>
            </Animated.View>
          ) : null;
        })()}

        {matches && matches.length > 0 ? <FilterBar value={filter} onChange={setFilter} matches={matches} /> : null}

        {matches === null ? (
          <View style={{ gap: space(3) }}>
            {[0, 1, 2].map((i) => (
              <SkeletonCard key={i} delay={i * 120} />
            ))}
          </View>
        ) : matches.length === 0 ? (
          <Card bg={color.paperDeep}>
            <View style={{ alignItems: "center", gap: space(3) }}>
              <Puck mood="idle" size={90} />
              <Text style={{ fontFamily: font.black, fontSize: 20, color: color.ink, textAlign: "center" }}>No one to meet yet</Text>
              <Body muted style={{ textAlign: "center" }}>Bump phones with someone. Their people show up here.</Body>
            </View>
          </Card>
        ) : list.length === 0 ? (
          <Body muted style={{ textAlign: "center", paddingVertical: space(6) }}>Nobody here yet. Try another filter.</Body>
        ) : (
          list.map((m, i) => (
            <Animated.View key={m.targetId} entering={FadeInDown.delay(Math.min(i, 6) * 70).springify().damping(15)} layout={LinearTransition.springify().damping(16)}>
              <MatchCard match={m} shared={decode(m)} delay={Math.min(i, 6) * 70} loading={requesting === m.targetId} onRequest={() => requestIntro(m)} />
            </Animated.View>
          ))
        )}
      </ScrollView>

      <Modal visible={celebrate !== null} transparent animationType="fade" onRequestClose={() => setCelebrate(null)}>
        <View style={{ flex: 1, backgroundColor: "rgba(17,17,17,0.6)", justifyContent: "center", padding: space(6) }}>
          {celebrate ? (
            <Animated.View entering={FadeIn.duration(200)}>
              <Card bg={color.sunshine}>
                <View style={{ alignItems: "center", gap: space(3), paddingVertical: space(2) }}>
                  <PairMoment me={{ name: session?.name ?? "You", avatarUrl: session?.avatarUrl }} them={{ name: celebrate.targetName ?? "?", avatarUrl: celebrate.avatarUrl }} />
                  <Title style={{ textAlign: "center" }}>It’s a vibe! Meet {celebrate.targetName}.</Title>
                  <Body style={{ textAlign: "center" }}>
                    {celebrate.bridgeName} vouched for you. Check your texts: the intro just landed.
                  </Body>
                  <ChunkyButton title="Love that" variant="ink" onPress={() => setCelebrate(null)} style={{ alignSelf: "stretch" }} />
                </View>
              </Card>
            </Animated.View>
          ) : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/** Segmented filter with a sliding ink pill. */
function FilterBar({ value, onChange, matches }: { value: Filter; onChange: (f: Filter) => void; matches: SecondDegreeMatch[] }) {
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  const idx = FILTERS.findIndex((f) => f.key === value);
  const seg = w / FILTERS.length;
  useEffect(() => {
    if (seg) x.set(withSpring(idx * seg, { damping: 16, stiffness: 220 }));
  }, [idx, seg, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const count = (f: Filter) =>
    matches.filter((m) => (f === "hot" ? m.score >= 75 : f === "waiting" ? m.introState === "PENDING_BRIDGE" : f === "met" ? revealedState(m) : true)).length;
  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width - space(2) - border * 2)}
      style={{ flexDirection: "row", padding: space(1), borderRadius: radius.md, borderWidth: border, borderColor: color.ink, backgroundColor: color.white }}
    >
      {seg ? <Animated.View style={[{ position: "absolute", top: space(1), left: space(1), bottom: space(1), width: seg, borderRadius: radius.sm, backgroundColor: color.ink }, pill]} /> : null}
      {FILTERS.map((f) => {
        const active = f.key === value;
        return (
          <Pressable
            key={f.key}
            onPress={() => {
              haptic.select();
              onChange(f.key);
            }}
            style={{ flex: 1, paddingVertical: space(2), alignItems: "center" }}
          >
            <Text style={{ fontFamily: font.black, fontSize: 13, color: active ? color.paper : color.ink }}>{f.label}</Text>
            <Text style={{ fontFamily: font.monoBold, fontSize: 10, color: active ? color.sunshine : color.greyDeep }}>{count(f.key)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function MatchCard({ match: m, shared, delay, loading, onRequest }: {
  match: SecondDegreeMatch;
  shared: Shared;
  delay: number;
  loading: boolean;
  onRequest: () => void;
}) {
  const revealed = Boolean(m.targetName);
  const heat = heatColor(m.score);
  const hooks = [...shared.items.map((h) => ({ h, mine: true })), ...shared.interests.map((h) => ({ h, mine: false }))].slice(0, 5);
  const [peek, setPeek] = useState(false);
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  useEffect(() => {
    if (!peek) return;
    const t = setTimeout(() => setPeek(false), 1800);
    return () => clearTimeout(t);
  }, [peek]);

  return (
    <PressTilt
      max={6}
      onLongPress={
        revealed
          ? undefined
          : () => {
              // Trying to peek at a blurred face: Puck says no.
              haptic.warning();
              shake.set(withSequence(withTiming(-8, { duration: 50 }), withTiming(8, { duration: 70 }), withTiming(-5, { duration: 60 }), withSpring(0)));
              setPeek(true);
            }
      }
    >
      <View style={{ paddingBottom: shadowOffset, paddingRight: shadowOffset }}>
        <View style={{ position: "absolute", top: shadowOffset, left: shadowOffset, right: 0, bottom: 0, backgroundColor: color.ink, borderRadius: radius.lg }} />
        <View style={{ backgroundColor: revealed ? color.white : color.white, borderWidth: border, borderColor: color.ink, borderRadius: radius.lg, padding: space(4), gap: space(4), overflow: "hidden" }}>
          {m.score >= 75 ? <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 8, backgroundColor: color.tomato }} /> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: space(4) }}>
            <Animated.View style={shakeStyle}>
              <Avatar uri={m.avatarUrl} tiny={m.avatarTiny} blurred={!revealed} name={m.targetName} size={64} ring={heat} />
            </Animated.View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: font.black, fontSize: 22, color: color.ink }}>{revealed ? m.targetName : "Someone you’d like"}</Text>
              <Body muted style={{ fontSize: 14 }}>
                {peek
                  ? `No peeking. Ask ${m.bridgeName} to vouch.`
                  : `via ${m.bridgeName}${m.warm ? " · 📸 warm intro" : ""}${m.otherMutuals > 0 ? ` · +${m.otherMutuals} other mutual${m.otherMutuals > 1 ? "s" : ""}` : ""}`}
              </Body>
            </View>
            <ScoreRing score={m.score} fill={heat} delay={delay + 150} />
          </View>

          {hooks.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
              {hooks.map(({ h, mine }, i) => (
                <Animated.View
                  key={h}
                  entering={FadeIn.delay(delay + 200 + i * 60)}
                  style={{ paddingVertical: space(1), paddingHorizontal: space(2.5), borderRadius: radius.pill, backgroundColor: mine ? color.tomato : color.paperDeep, borderWidth: border, borderColor: color.ink }}
                >
                  <Text style={{ fontFamily: font.bold, fontSize: 13, color: mine ? color.white : color.ink }}>{mine ? `You both love ${h}` : h}</Text>
                </Animated.View>
              ))}
            </View>
          ) : null}

          <VouchButton match={m} loading={loading} onRequest={onRequest} />
        </View>
      </View>
    </PressTilt>
  );
}

/** Grey placeholder that gently pulses while People loads. */
function SkeletonCard({ height = 96, delay = 0 }: { height?: number; delay?: number }) {
  const o = useSharedValue(0.45);
  useEffect(() => {
    const t = setTimeout(() => o.set(withRepeat(withSequence(withTiming(1, { duration: 650 }), withTiming(0.45, { duration: 650 })), -1)), delay);
    return () => clearTimeout(t);
  }, [o, delay]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View
      style={[{ height, borderRadius: radius.lg, borderWidth: border, borderColor: color.grey, backgroundColor: color.paperDeep }, style]}
    />
  );
}
