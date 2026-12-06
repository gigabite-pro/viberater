// Tap to Vibe: an accelerometer spike on both phones -> POST /api/bump -> new 1st-degree edge.
// Puck sits in a sonar field (drag to spin him, tap to boop), a live meter shows how hard
// you clinked, and a pair lands as two faces smashing together.
import * as Location from "expo-location";
import { router, useFocusEffect } from "expo-router";
import { Accelerometer } from "expo-sensors";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, useSharedValue, withTiming } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { BumpMeter, PairMoment } from "@/components/bump-fx";
import { BumpSnap, type SnapResult } from "@/components/bump-snap";
import { BeaconOverlay } from "@/components/beacon-overlay";
import { PodOverlay } from "@/components/pod-overlay";
import { type PuckMood } from "@/components/puck";
import { Puck3D } from "@/components/puck3d";
import { Body, Card, ChunkyButton, Field, Mono, Title } from "@/components/ui";
import { api, ApiError, type Partner } from "@/lib/api";
import { getSession, saveSession, updateSession, useSession } from "@/lib/session";
import { useScreenFocused } from "@/lib/use-screen-focused";
import { border, color, font, radius, space } from "@/theme";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sounds";

const G_THRESHOLD = 2.2;
const COOLDOWN_MS = 2500;
const SCOPE = "global"; // later: the active Lure / event code

const DIZZY_LINES = ["Wheee… the room is spinning.", "Too… many… rotations.", "I see stars. Literally.", "Who are you? Who am I?", "Okay. Okay. I’m good. (I’m not.)"];
const BOOP_LINES = ["Hey! That tickles.", "Boop received.", "I’m listening for a clink, not a poke.", "Again. Do it again.", "Okay okay, I’m awake."];

type State =
  | { kind: "listening"; note?: string }
  | { kind: "bumping" }
  | { kind: "paired"; partner: Partner }
  | { kind: "missed"; reason: string };

export default function Bump() {
  const { session } = useSession();
  // The optional 20-second photo after a real bump (not after connect-by-code).
  const [snapFor, setSnapFor] = useState<Partner | null>(null);
  const [snap, setSnap] = useState<SnapResult | null>(null);
  // Codes can change (provisional viber… -> first name), so refresh the cached one.
  useEffect(() => {
    api.me().then((m) => { if (m.username !== getSession()?.username) void updateSession({ username: m.username }); }).catch(() => {});
  }, []);
  const focused = useScreenFocused();
  const [state, setState] = useState<State>({ kind: "listening" });
  const [username, setUsername] = useState("");
  const [boopLine, setBoopLine] = useState<string | null>(null);
  const boops = useRef(0);
  const lastBump = useRef(0);
  const busy = useRef(false);
  const coords = useRef<{ lat: number; lng: number } | null>(null);
  const level = useSharedValue(0);
  const peak = useRef(0);

  // Coarse location so bumps only pair with people in the same place.
  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return;
      const pos = (await Location.getLastKnownPositionAsync()) ??
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      if (pos) coords.current = { lat: pos.coords.latitude, lng: pos.coords.longitude };
    })().catch(() => {});
  }, []);

  useEffect(() => {
    if (!boopLine) return;
    const t = setTimeout(() => setBoopLine(null), 1800);
    return () => clearTimeout(t);
  }, [boopLine]);

  const fire = useCallback(async (g: number) => {
    if (busy.current) return;
    busy.current = true;
    setState({ kind: "bumping" });
    haptic.bump();
    try {
      const res = await api.bump({ g, scope: SCOPE, ...(coords.current ?? {}) });
      if (res.paired && res.partner) {
        const partner = res.partner;
        setSnap(null);
        setState({ kind: "paired", partner });
        setTimeout(() => void haptic.paired(), 200); // lands with the faces' clink
        setTimeout(() => sound.chime(), 200);
        setTimeout(() => setSnapFor(partner), 1800); // let the pair moment land, then the camera
      } else {
        setState({ kind: "missed", reason: "No one bumped back. Try again, at the same time." });
        haptic.warning();
      }
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "network";
      setState({ kind: "missed", reason: code === "network" || code === "timeout" ? "Lost the server. Wi-Fi okay?" : "That bump fizzled. Try again." });
      haptic.error();
    } finally {
      busy.current = false;
    }
  }, []);

  // Listen only while this screen is focused. The meter shows g above resting, with a
  // little peak-hold so a sharp clink is visible.
  useFocusEffect(
    useCallback(() => {
      Accelerometer.setUpdateInterval(40);
      const sub = Accelerometer.addListener(({ x, y, z }) => {
        const g = Math.sqrt(x * x + y * y + z * z);
        peak.current = Math.max(Math.max(0, g - 1), peak.current * 0.86);
        level.set(withTiming(peak.current, { duration: 50 }));
        const now = Date.now();
        if (g > G_THRESHOLD && now - lastBump.current > COOLDOWN_MS) {
          lastBump.current = now;
          void fire(g);
        }
      });
      return () => sub.remove();
    }, [fire, level]),
  );

  async function addByUsername() {
    const u = username.trim().toLowerCase();
    if (!u) return;
    setState({ kind: "bumping" });
    try {
      const res = await api.connect(u);
      setUsername("");
      setState({ kind: "paired", partner: res.partner });
      setTimeout(() => void haptic.paired(), 200);
    } catch {
      setState({ kind: "missed", reason: `Couldn’t find "${u}". Check the code on their screen.` });
      haptic.warning();
    }
  }

  function dizzy() {
    setBoopLine(DIZZY_LINES[Math.floor(Math.random() * DIZZY_LINES.length)]);
  }

  function boop() {
    setBoopLine(BOOP_LINES[boops.current++ % BOOP_LINES.length]);
  }

  const mood: PuckMood =
    state.kind === "paired" ? "cheer" : state.kind === "missed" ? "sad" : state.kind === "bumping" ? "thinking" : "listening";
  const stage = 300;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.paper }} edges={["top"]}>
      <BeaconOverlay />
      <PodOverlay />
      <BumpSnap
        key={snapFor?.id ?? "none"}
        partner={snapFor}
        onClose={(r) => {
          setSnapFor(null);
          if (r) setSnap(r);
        }}
      />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space(6), paddingTop: space(3), gap: space(5) }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Text style={{ fontFamily: font.black, fontSize: 30, color: color.ink, letterSpacing: -0.6 }}>Bump</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space(2), paddingHorizontal: space(3), paddingVertical: space(1.5), borderRadius: radius.pill, borderWidth: border, borderColor: color.ink, backgroundColor: color.white }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: state.kind === "bumping" ? color.tomato : color.mint }} />
              <Text style={{ fontFamily: font.monoBold, fontSize: 12, color: color.ink }}>{state.kind === "bumping" ? "PAIRING" : "LISTENING"}</Text>
            </View>
          </View>

          {state.kind === "paired" ? (
            <Animated.View entering={FadeIn.duration(150)} style={{ alignItems: "center", gap: space(4) }}>
              <PairMoment me={{ name: session?.name ?? "You", avatarUrl: session?.avatarUrl }} them={{ name: state.partner.name, avatarUrl: state.partner.avatarUrl }} />
              <Animated.View entering={FadeInDown.delay(300).duration(260)}>
                <Title style={{ textAlign: "center" }}>You + {state.partner.name}.{"\n"}Connected.</Title>
              </Animated.View>
              <Animated.View entering={FadeInDown.delay(500)} style={{ alignSelf: "stretch", gap: space(3) }}>
                <Body muted style={{ textAlign: "center" }}>Now see who {state.partner.name} knows that you’d click with.</Body>
                {snap ? (
                  <View style={{ alignItems: "center", gap: space(2) }}>
                    <View style={{ backgroundColor: color.white, padding: space(2), paddingBottom: space(5), borderWidth: border, borderColor: color.ink, transform: [{ rotate: "2deg" }] }}>
                      <Image source={{ uri: snap.uri }} style={{ width: 150, height: 150 }} />
                    </View>
                    {snap.perk ? (
                      <Body style={{ textAlign: "center", fontFamily: font.bold }}>🎁 Unlocked: {snap.perk.title}</Body>
                    ) : null}
                  </View>
                ) : null}
                <ChunkyButton title={`See ${state.partner.name}’s people`} onPress={() => router.navigate("/matches")} />
                <ChunkyButton title="Bump someone else" variant="paper" small onPress={() => setState({ kind: "listening" })} />
              </Animated.View>
            </Animated.View>
          ) : (
            <>
              <View style={{ height: stage, alignItems: "center", justifyContent: "center" }}>
                {/* Sonar rings live inside the 3D scene: animated RN views overlapping a GL
                    canvas stop it from presenting frames on iOS. */}
                {focused ? (
                  <Puck3D mood={mood} size={170} interactive onBoop={boop} onDizzy={dizzy} sonar={state.kind === "bumping" ? "busy" : state.kind === "listening" ? "idle" : undefined} />
                ) : (
                  <View style={{ width: 170, height: 170 }} />
                )}
              </View>
              <View style={{ height: 36, alignItems: "center", marginTop: -space(6) }}>
                {boopLine ? (
                  <Animated.View
                    key={boopLine}
                    entering={FadeIn.duration(160)}
                    style={{ paddingHorizontal: space(3), paddingVertical: space(1.5), borderRadius: radius.md, borderWidth: border, borderColor: color.ink, backgroundColor: color.white }}
                  >
                    <Text style={{ fontFamily: font.bold, fontSize: 13, color: color.ink }}>{boopLine}</Text>
                  </Animated.View>
                ) : (
                  <Text style={{ fontFamily: font.mono, fontSize: 12, color: color.greyDeep }}>drag Puck to spin · tap to boop</Text>
                )}
              </View>

              <View style={{ alignItems: "center", gap: space(2) }}>
                {state.kind === "missed" ? (
                  <>
                    <Title style={{ textAlign: "center" }}>Missed it.</Title>
                    <Body muted style={{ textAlign: "center" }}>{state.reason}</Body>
                    <ChunkyButton title="Try again" variant="ink" onPress={() => setState({ kind: "listening" })} style={{ marginTop: space(2) }} />
                  </>
                ) : (
                  <>
                    <Title style={{ textAlign: "center" }}>{state.kind === "bumping" ? "Feeling for the other phone…" : "Tap phones to vibe"}</Title>
                    <Body muted style={{ textAlign: "center" }}>
                      {state.kind === "listening" && state.note ? state.note : "Hold your phone, give theirs a firm little clink, at the same time."}
                    </Body>
                  </>
                )}
              </View>

              <BumpMeter level={level} goal={G_THRESHOLD - 1} />

              {/* No clink needed: both people tap this within a second or so of each other
                  (pairing uses server time). Also the way to bump in the dev build, where
                  shaking the phone opens the Expo dev menu. */}
              {state.kind !== "bumping" ? (
                <View style={{ alignItems: "center", gap: space(1) }}>
                  <ChunkyButton title="Tap to bump" variant="sunshine" onPress={() => void fire(G_THRESHOLD + 0.6)} style={{ alignSelf: "stretch" }} />
                  <Text style={{ fontFamily: font.mono, fontSize: 12, color: color.greyDeep }}>both tap it together, on 3</Text>
                </View>
              ) : null}
            </>
          )}

          <Card bg={color.paperDeep}>
            <View style={{ gap: space(3) }}>
              <Text style={{ fontFamily: font.bold, fontSize: 16, color: color.ink }}>Bump not landing?</Text>
              <View style={{ flexDirection: "row", alignItems: "baseline", gap: space(2) }}>
                <Body muted>Your code</Body>
                <Mono style={{ fontSize: 20, fontFamily: font.monoBold }}>{session?.username}</Mono>
              </View>
              <Field label="Their code" value={username} onChangeText={setUsername} placeholder="sarah" autoCapitalize="none" autoCorrect={false} onSubmitEditing={addByUsername} returnKeyType="go" />
              <ChunkyButton title="Connect by code" variant="paper" small onPress={addByUsername} disabled={!username.trim()} />
            </View>
          </Card>

          {__DEV__ ? (
            <View style={{ gap: space(3) }}>
              <ChunkyButton
                title={`Dev: practice bump with ${username.trim() || "liam"}`}
                variant="sunshine"
                small
                onPress={async () => {
                  const who = username.trim().toLowerCase() || "liam";
                  try {
                    const r = await api.armStandIn(who);
                    setUsername("");
                    setState({ kind: "listening", note: `${r.partner} is standing by (dev). Give your phone a firm bump in the next minute.` });
                    haptic.success();
                  } catch {
                    setState({ kind: "missed", reason: `Couldn’t find "${who}".` });
                    haptic.warning();
                  }
                }}
              />
              <ChunkyButton title="Dev: simulate bump" variant="sunshine" small onPress={() => void fire(2.8)} />
              <ChunkyButton
                title="Dev: sign out"
                variant="paper"
                small
                onPress={async () => {
                  await saveSession(null);
                  router.replace("/welcome");
                }}
              />
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
