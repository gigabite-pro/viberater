// When someone at the event taps "Flash their screen" on me: my whole screen pulses bright
// with their name so they can spot me across the room. Polls while mounted.
import { useEffect, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, interpolateColor } from "react-native-reanimated";
import { api } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { useScreenFocused } from "@/lib/use-screen-focused";
import { color, font, space } from "@/theme";

const POLL_MS = 2500;

// Shared across every mounted overlay: who I've dismissed (until their flash expires), and a
// way for any screen to say "check now" (e.g. right after a dev button flashes me).
const dismissedUntil = new Map<string, number>();
const pokes = new Set<() => void>();
export function checkBeaconsNow() {
  pokes.forEach((p) => p());
}

export function BeaconOverlay() {
  // Tabs keep screens mounted, so several screens host this overlay: only the one you're
  // looking at polls and shows it (otherwise the flashes stack up).
  const focused = useScreenFocused();
  const [from, setFrom] = useState<{ id: string; name: string; leftS: number } | null>(null);
  const t = useSharedValue(0);

  useEffect(() => {
    if (!focused) return;
    let alive = true;
    const tick = async () => {
      try {
        const { beacons } = await api.beacons();
        if (!alive) return;
        const now = Date.now();
        const b = beacons.find((x) => (dismissedUntil.get(x.id) ?? 0) < now) ?? null;
        setFrom(b);
      } catch {
        // offline: try again next tick
      }
    };
    void tick();
    const iv = setInterval(tick, POLL_MS);
    pokes.add(tick);
    return () => {
      alive = false;
      clearInterval(iv);
      pokes.delete(tick);
    };
  }, [focused]);

  // Pulse + buzz while it's showing.
  const showing = focused && from !== null;
  useEffect(() => {
    if (!showing) return;
    t.set(withRepeat(withSequence(withTiming(1, { duration: 350 }), withTiming(0, { duration: 350 })), -1));
    haptic.bump();
    const iv = setInterval(() => haptic.bump(), 700);
    return () => clearInterval(iv);
  }, [showing, t]);

  const bg = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(t.value, [0, 1], [color.tomato, color.sunshine]) }));

  return (
    <Modal visible={focused && from !== null} animationType="fade" presentationStyle="overFullScreen" transparent>
      <Animated.View style={[{ flex: 1, alignItems: "center", justifyContent: "center", padding: space(8), gap: space(6) }, bg]}>
        <Text style={{ fontSize: 90 }}>👋</Text>
        <Text style={{ fontFamily: font.black, fontSize: 40, color: color.ink, textAlign: "center", letterSpacing: -1 }}>
          {from?.name} is looking for you!
        </Text>
        <Text style={{ fontFamily: font.bold, fontSize: 18, color: color.ink, textAlign: "center" }}>Hold your phone up so they can spot you.</Text>
        <Pressable
          onPress={() => {
            haptic.tap();
            if (from) {
              dismissedUntil.set(from.id, Date.now() + (from.leftS + 5) * 1000);
              api.ackBeacon(from.id).catch(() => {}); // ends it on the server too
            }
            setFrom(null);
          }}
          style={{ marginTop: space(4), paddingVertical: space(3), paddingHorizontal: space(6), borderRadius: 999, borderWidth: 2, borderColor: color.ink, backgroundColor: color.white }}
        >
          <View>
            <Text style={{ fontFamily: font.black, fontSize: 18, color: color.ink }}>They found me</Text>
          </View>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}
