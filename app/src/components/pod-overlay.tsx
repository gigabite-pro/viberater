// Vibe Pods on the phone. When the creator taps "Pod time!", every phone in a pod flashes the
// pod's colour with who's in it ("You're in the 🟢 Green pod · run club & film"), so people
// find each other by looking for the same colour around the room. "Hold up my colour" turns
// the whole screen that colour to wave around. Only the focused screen polls and shows it.
import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { Avatar } from "@/components/avatar";
import { api, type MyPod } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sounds";
import { useScreenFocused } from "@/lib/use-screen-focused";
import { color, font, space } from "@/theme";

const POLL_MS = 3000;
// Pod rounds already revealed on this phone. Saved, so closing the app and opening it again
// doesn't pop the same pod back up (a pod stays "active" on the server for 30 minutes).
const SEEN_KEY = "vr.pods.seen.v1";
const seen = new Set<string>();
const seenLoaded: Promise<void> = SecureStore.getItemAsync(SEEN_KEY)
  .then((raw) => {
    for (const id of raw ? (JSON.parse(raw) as string[]) : []) seen.add(id);
  })
  .catch(() => {});
function markSeen(podId: string) {
  if (seen.has(podId)) return;
  seen.add(podId);
  void SecureStore.setItemAsync(SEEN_KEY, JSON.stringify([...seen].slice(-50))).catch(() => {});
}
const openers = new Set<(pod: MyPod) => void>();

/** Show my pod's colour full screen (e.g. from the Events card). */
export function holdUpPodColor(pod: MyPod) {
  openers.forEach((o) => o(pod));
}

export function PodOverlay() {
  const focused = useScreenFocused();
  const [pod, setPod] = useState<MyPod | null>(null);
  const [mode, setMode] = useState<"reveal" | "hold" | null>(null);
  const t = useSharedValue(0);

  useEffect(() => {
    if (!focused) return;
    let alive = true;
    const tick = async () => {
      try {
        await seenLoaded;
        const { pod: p } = await api.pods();
        if (!alive) return;
        if (!p) {
          // The creator ended pod time (or it timed out): drop the pod screen.
          setMode((m) => (m ? null : m));
          return;
        }
        if (seen.has(p.podId)) return;
        markSeen(p.podId);
        setPod(p);
        setMode("reveal");
      } catch {
        // offline: next tick
      }
    };
    void tick();
    const iv = setInterval(tick, POLL_MS);
    const open = (p: MyPod) => {
      markSeen(p.podId);
      setPod(p);
      setMode("hold");
    };
    openers.add(open);
    return () => {
      alive = false;
      clearInterval(iv);
      openers.delete(open);
    };
  }, [focused]);

  const showing = focused && pod !== null && mode !== null;
  useEffect(() => {
    if (!showing) return;
    t.set(withRepeat(withSequence(withTiming(1, { duration: 420 }), withTiming(0, { duration: 420 })), -1));
    if (mode === "reveal") {
      sound.chime();
      void haptic.celebrate();
    }
    const iv = setInterval(() => haptic.tick(), 840);
    return () => clearInterval(iv);
  }, [showing, mode, t]);

  const hex = pod?.color.hex ?? color.tomato;
  const dark = pod?.color.key === "black" || pod?.color.key === "purple" || pod?.color.key === "brown";
  const fg = dark ? color.white : color.ink;
  const bg = useAnimatedStyle(() => ({
    backgroundColor: mode === "hold" ? hex : interpolateColor(t.value, [0, 1], [hex, color.white]),
  }));

  const close = () => {
    haptic.tap();
    setMode(null);
  };

  return (
    <Modal visible={showing} animationType="fade" presentationStyle="overFullScreen" transparent>
      <Pressable style={{ flex: 1 }} onPress={mode === "hold" ? close : undefined}>
        <Animated.View style={[{ flex: 1, alignItems: "center", justifyContent: "center", padding: space(8), gap: space(5) }, bg]}>
          {mode === "hold" ? (
            <>
              <Text style={{ fontSize: 120 }}>{pod?.color.emoji}</Text>
              <Text style={{ fontFamily: font.black, fontSize: 56, color: fg, letterSpacing: -1.5, textAlign: "center" }}>{pod?.color.name} pod</Text>
              <Text style={{ fontFamily: font.bold, fontSize: 16, color: fg, opacity: 0.8 }}>Tap to close</Text>
            </>
          ) : (
            <>
              <Text style={{ fontFamily: font.monoBold, fontSize: 14, color: color.ink }}>🎨 POD TIME · {pod?.event.toUpperCase()}</Text>
              <Text style={{ fontFamily: font.black, fontSize: 42, color: color.ink, textAlign: "center", letterSpacing: -1, lineHeight: 46 }}>
                You&apos;re in the {pod?.color.emoji} {pod?.color.name} pod
              </Text>
              {pod?.topic ? <Text style={{ fontFamily: font.bold, fontSize: 18, color: color.ink }}>{pod.topic}</Text> : null}
              <View style={{ flexDirection: "row", gap: space(2) }}>
                {pod?.members.map((m) => (
                  <View key={m.id} style={{ alignItems: "center", gap: 4 }}>
                    <Avatar uri={m.avatarUrl} name={m.name} size={60} ring={color.white} />
                    <Text style={{ fontFamily: font.black, fontSize: 14, color: color.ink }}>{m.name}</Text>
                  </View>
                ))}
              </View>
              <Text style={{ fontFamily: font.bold, fontSize: 17, color: color.ink, textAlign: "center" }}>
                Look for the other {pod?.color.name.toLowerCase()} screens in the room.
              </Text>
              <View style={{ gap: space(3), alignSelf: "stretch" }}>
                <Pressable
                  onPress={() => {
                    haptic.tap();
                    setMode("hold");
                  }}
                  style={{ paddingVertical: space(4), borderRadius: 16, borderWidth: 2, borderColor: color.ink, backgroundColor: color.ink, alignItems: "center" }}
                >
                  <Text style={{ fontFamily: font.black, fontSize: 18, color: color.white }}>Hold up my colour</Text>
                </Pressable>
                <Pressable onPress={close} style={{ paddingVertical: space(3), alignItems: "center" }}>
                  <Text style={{ fontFamily: font.bold, fontSize: 16, color: color.ink }}>Got it</Text>
                </Pressable>
              </View>
            </>
          )}
        </Animated.View>
      </Pressable>
    </Modal>
  );
}
