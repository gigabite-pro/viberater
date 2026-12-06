// "Me": your Vibe-Rater as a holo trading card (tilt it, flip it, change your photo),
// your vibe as a 3D shape you can poke, and every connected source as a tile.
import * as Linking from "expo-linking";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, ScrollView, Switch, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { INTERESTS, interestLabel, isInterestSlug } from "@viberater/shared";
import { PressTilt } from "@/components/motion";
import { Body, Card, ChunkyButton } from "@/components/ui";
import { VibeCard } from "@/components/vibe-card";
import { VibeOrb } from "@/components/vibe-orb";
import { api } from "@/lib/api";
import { changeAvatar } from "@/lib/avatar";
import { runConsent } from "@/lib/consent";
import { SIMULATED_SOURCES } from "@/lib/demo-sources";
import { getExtraSources } from "@/lib/extra-sources";
import { saveSession, updateSession, useSession } from "@/lib/session";
import { useScreenFocused } from "@/lib/use-screen-focused";
import { border, color, font, radius, shadowOffset, space } from "@/theme";
import { haptic } from "@/lib/haptics";

interface MeState {
  name: string;
  username: string;
  ig: string | null;
  discoverable: boolean;
  tags: string[];
  hashes: number;
  vibe: number[] | null;
}

interface Conn {
  calendar: boolean;
  gmail: boolean;
  youtube: boolean;
  spotify: boolean;
  extra: string[];
}

const CAT_COLOR = { music: color.tomato, content: color.sunshine, irl: color.white } as const;

export default function Me() {
  const { session } = useSession();
  const focused = useScreenFocused();
  const [me, setMe] = useState<MeState | null>(null);
  const [conn, setConn] = useState<Conn | null>(null);
  const [counts, setCounts] = useState({ friends: 0, matches: 0 });
  const [gmailBusy, setGmailBusy] = useState(false);
  const [scrollLock, setScrollLock] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

  const load = useCallback(() => {
    const meReq = api.me();
    meReq
      .then((m) => {
        setMe({
          name: m.name,
          username: m.username,
          ig: m.ig,
          discoverable: m.discoverable,
          tags: m.receipt.tags,
          hashes: m.receipt.entityHashes,
          vibe: m.receipt.vibe,
        });
        void updateSession({ avatarUrl: m.avatarUrl, username: m.username });
      })
      .catch(() => {});
    api
      .graph()
      .then((g) => setCounts({ friends: g.friends.length, matches: g.matches.length }))
      .catch(() => {});
    Promise.all([
      api.googleStatus().catch(() => null),
      api.syncStatus().catch(() => null),
      getExtraSources().catch(() => []),
      meReq.catch(() => null),
    ]).then(([g, y, extra, m]) =>
      setConn({
        calendar: Boolean(g && !g.placeholder && g.connected.calendar),
        gmail: Boolean(g && !g.placeholder && g.connected.gmail),
        youtube: Boolean(y && !y.placeholder && y.connected.youtube),
        spotify: Boolean(y && !y.placeholder && y.connected.spotify),
        // Apps connected on this phone, plus the server-built ones on a demo account (those
        // live on the server, so they survive this phone's storage being reset).
        extra: [
          ...new Set([
            ...extra.filter((x) => !x.placeholder).map((x) => x.source),
            ...(m?.simulateExtras ? SIMULATED_SOURCES.map((x) => x.source) : []),
          ]),
        ],
      }),
    );
  }, []);

  useFocusEffect(load);

  async function editPhoto() {
    if (photoBusy) return;
    setPhotoBusy(true);
    try {
      const next = await changeAvatar(session?.avatarUrl);
      if (next !== undefined) haptic.success();
    } catch {
      haptic.error();
      Alert.alert("Photo didn’t upload", "Is the Vibe-Rater server reachable?");
    } finally {
      setPhotoBusy(false);
    }
  }

  async function connectGmail() {
    setGmailBusy(true);
    try {
      const returnUrl = Linking.createURL("me");
      const link = await api.googleLink(returnUrl, "gmail");
      if (link.redirectUrl && !link.alreadyConnected) {
        await runConsent(link.redirectUrl, returnUrl, async () => (await api.googleStatus()).detail?.gmail);
      }
      haptic.success();
    } catch {
      haptic.warning();
    } finally {
      setGmailBusy(false);
      load();
    }
  }

  async function toggleDiscoverable(v: boolean) {
    haptic.select();
    setMe((m) => (m ? { ...m, discoverable: v } : m));
    try {
      await api.updateMe({ discoverable: v });
    } catch {
      setMe((m) => (m ? { ...m, discoverable: !v } : m));
    }
  }

  function signOut() {
    haptic.warning();
    Alert.alert("Sign out of this phone?", "Your account stays. Continue with Google brings you right back.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: async () => {
          await saveSession(null);
          router.replace("/welcome");
        },
      },
    ]);
  }

  const tagLabels = (me?.tags ?? []).filter(isInterestSlug).map(interestLabel);
  // Strongest interest per category, for the orb legend.
  const topByCat = (["music", "content", "irl"] as const).map((cat) => {
    let best: { label: string; v: number } | null = null;
    INTERESTS.forEach((it, i) => {
      const v = me?.vibe?.[i] ?? 0;
      if (it.category === cat && v > 0.05 && (!best || v > best.v)) best = { label: it.label, v };
    });
    return { cat, best: best as { label: string; v: number } | null };
  });

  const tiles: { key: string; label: string; glyph: string; on: boolean; onPress?: () => void; busy?: boolean }[] = [
    { key: "cal", label: "Calendar", glyph: "31", on: Boolean(conn?.calendar) },
    { key: "yt", label: "YouTube", glyph: "▶", on: Boolean(conn?.youtube), onPress: () => router.push("/sync") },
    { key: "sp", label: "Spotify", glyph: "♫", on: Boolean(conn?.spotify), onPress: () => router.push("/sync") },
    { key: "gm", label: "Gmail", glyph: "@", on: Boolean(conn?.gmail), onPress: conn?.gmail ? undefined : connectGmail, busy: gmailBusy },
    ...(conn?.extra ?? []).map((x) => ({ key: x, label: x[0].toUpperCase() + x.slice(1), glyph: x[0].toUpperCase(), on: true })),
    { key: "more", label: "More apps", glyph: "+", on: false, onPress: () => router.push("/connect-more") },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.paper }} edges={["top"]}>
      <ScrollView scrollEnabled={!scrollLock} contentContainerStyle={{ padding: space(6), paddingTop: space(3), gap: space(5) }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ fontFamily: font.black, fontSize: 30, color: color.ink, letterSpacing: -0.6 }}>Your card</Text>
          <Text style={{ fontFamily: font.mono, fontSize: 12, color: color.greyDeep }}>drag · tap to flip</Text>
        </View>

        <VibeCard
          name={me?.name || session?.name || ""}
          username={me?.username ?? session?.username ?? ""}
          ig={me?.ig}
          avatarUrl={session?.avatarUrl}
          tags={tagLabels}
          vibe={me?.vibe ?? null}
          stats={{ friends: counts.friends, matches: counts.matches, vibes: me?.hashes ?? 0 }}
          discoverable={me?.discoverable ?? true}
          onEditPhoto={editPhoto}
          onInteract={setScrollLock}
        />

        <Animated.View entering={FadeInDown.delay(120).springify().damping(14)}>
          <Card>
            <View style={{ gap: space(3) }}>
              <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
                <Text style={{ fontFamily: font.black, fontSize: 20, color: color.ink }}>Your vibe shape</Text>
                <Text style={{ fontFamily: font.mono, fontSize: 12, color: color.greyDeep }}>spin it · poke it</Text>
              </View>
              <View style={{ marginHorizontal: -space(4), backgroundColor: color.paper, borderTopWidth: border, borderBottomWidth: border, borderColor: color.ink }}>
                {focused ? <VibeOrb vibe={me?.vibe ?? null} height={250} onInteract={setScrollLock} /> : <View style={{ height: 250 }} />}
              </View>
              {me?.vibe ? (
                <View style={{ gap: space(2) }}>
                  {topByCat.map(({ cat, best }) => (
                    <View key={cat} style={{ flexDirection: "row", alignItems: "center", gap: space(2) }}>
                      <View style={{ width: 14, height: 14, borderRadius: 4, borderWidth: border, borderColor: color.ink, backgroundColor: CAT_COLOR[cat] }} />
                      <Text style={{ fontFamily: font.bold, fontSize: 14, color: color.ink, width: 72 }}>{cat === "irl" ? "IRL" : cat[0].toUpperCase() + cat.slice(1)}</Text>
                      <Text style={{ fontFamily: font.medium, fontSize: 14, color: best ? color.ink : color.greyDeep, flex: 1 }} numberOfLines={1}>
                        {best ? `mostly ${best.label}` : "quiet here"}
                      </Text>
                    </View>
                  ))}
                  <Body muted style={{ fontSize: 13 }}>{me.hashes} hashed artists, channels and more shape this. Only the 48 numbers live on our server.</Body>
                </View>
              ) : (
                <Body muted>No vibe yet, so you’re a pebble. Sync it and watch the shape grow.</Body>
              )}
              <View style={{ flexDirection: "row", gap: space(3) }}>
                <ChunkyButton title={me?.vibe ? "Re-sync my vibe" : "Sync my vibe"} small onPress={() => router.push("/sync")} style={{ flex: 1 }} />
                <ChunkyButton title="Receipt" variant="paper" small onPress={() => router.push("/receipt")} />
              </View>
            </View>
          </Card>
        </Animated.View>

        {/* Fan / creator switch */}
        <Card>
          <View style={{ gap: space(3) }}>
            <Text style={{ fontFamily: font.black, fontSize: 18, color: color.ink }}>Mode</Text>
            <View style={{ flexDirection: "row", borderWidth: border, borderColor: color.ink, borderRadius: radius.pill, overflow: "hidden" }}>
              {(["fan", "creator"] as const).map((m) => {
                const on = (session?.mode ?? "fan") === m;
                return (
                  <Pressable
                    key={m}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    onPress={async () => {
                      if (on) return;
                      haptic.select();
                      if (m === "creator") {
                        await api.updateMe({ isCreator: true }).catch(() => {});
                        await updateSession({ mode: "creator" });
                        router.replace("/creator");
                      } else {
                        await updateSession({ mode: "fan" });
                      }
                    }}
                    style={{ flex: 1, paddingVertical: space(2.5), alignItems: "center", backgroundColor: on ? color.ink : color.white }}
                  >
                    <Text style={{ fontFamily: font.black, fontSize: 15, color: on ? color.paper : color.ink }}>
                      {m === "fan" ? "👋 Meet people" : "★ Creator"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Body muted style={{ fontSize: 13 }}>Creator mode lets you drop events to your fans, run Pod time and see your Audience DNA.</Body>
          </View>
        </Card>

        <Animated.View entering={FadeInDown.delay(220).springify().damping(14)} style={{ gap: space(3) }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
            <Text style={{ fontFamily: font.black, fontSize: 20, color: color.ink }}>Where your vibe comes from</Text>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(3) }}>
            {tiles.map(({ key, ...t }) => (
              <SourceTile key={key} {...t} />
            ))}
          </View>
          <Body muted style={{ fontSize: 13 }}>Connected something new? Re-sync so it counts toward your vibe.</Body>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(300).springify().damping(14)}>
          <Card bg={me?.discoverable === false ? color.paperDeep : color.white}>
            <Pressable onPress={() => me && toggleDiscoverable(!me.discoverable)} style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
              <View style={{ flex: 1, gap: space(1) }}>
                <Text style={{ fontFamily: font.bold, fontSize: 16, color: color.ink }}>Let friends introduce me</Text>
                <Body muted style={{ fontSize: 14, lineHeight: 19 }}>Friends of friends can find a blurred card of you and ask for a vouch.</Body>
              </View>
              <Switch value={me?.discoverable ?? true} onValueChange={toggleDiscoverable} trackColor={{ true: color.tomato, false: color.grey }} />
            </Pressable>
          </Card>
        </Animated.View>

        <ChunkyButton title="Sign out of this phone" variant="paper" small onPress={signOut} />
      </ScrollView>
    </SafeAreaView>
  );
}

/** A chunky little app tile: tomato when connected, tap to connect when it can. */
function SourceTile({ label, glyph, on, onPress, busy }: { label: string; glyph: string; on: boolean; onPress?: () => void; busy?: boolean }) {
  return (
    <PressTilt onPress={onPress} disabled={!onPress} max={14}>
      <View style={{ paddingRight: shadowOffset, paddingBottom: shadowOffset }}>
        <View style={{ position: "absolute", left: shadowOffset, top: shadowOffset, right: 0, bottom: 0, borderRadius: radius.md, backgroundColor: color.ink }} />
        <View style={{ width: 92, height: 96, borderRadius: radius.md, borderWidth: border, borderColor: color.ink, backgroundColor: on ? color.tomato : color.white, padding: space(2.5), justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
            <View style={{ width: 32, height: 32, borderRadius: 10, borderWidth: border, borderColor: color.ink, backgroundColor: on ? color.white : color.sunshine, alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontFamily: font.black, fontSize: glyph.length > 1 ? 13 : 16, color: color.ink }}>{glyph}</Text>
            </View>
            <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: border, borderColor: color.ink, backgroundColor: on ? color.sunshine : color.paperDeep }} />
          </View>
          <View>
            <Text numberOfLines={1} style={{ fontFamily: font.black, fontSize: 14, color: on ? color.white : color.ink }}>{label}</Text>
            <Text style={{ fontFamily: font.monoBold, fontSize: 10, color: on ? color.white : color.greyDeep }}>{busy ? "…" : on ? "ON" : onPress ? "TAP TO ADD" : "OFF"}</Text>
          </View>
        </View>
      </View>
    </PressTilt>
  );
}
