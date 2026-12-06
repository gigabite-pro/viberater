// Bump screen effects: radar ripples behind Puck, a live "clink strength" meter fed by
// the accelerometer, and the pair moment where two faces smash together.
import { useEffect } from "react";
import { Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { Avatar } from "@/components/avatar";
import { border, color, font, radius, space } from "@/theme";

/** Live clink strength. `level` is g-force above resting (0 = still), threshold at `goal`. */
export function BumpMeter({ level, goal }: { level: SharedValue<number>; goal: number }) {
  const max = goal * 1.6;
  const fill = useAnimatedStyle(() => {
    const f = Math.min(1, level.value / max);
    return {
      width: `${f * 100}%`,
      backgroundColor: level.value >= goal ? color.tomato : color.sunshine,
    };
  });
  return (
    <View style={{ gap: space(1.5), alignSelf: "stretch" }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ fontFamily: font.bold, fontSize: 13, color: color.ink }}>Clink strength</Text>
        <Text style={{ fontFamily: font.mono, fontSize: 12, color: color.greyDeep }}>give it a shake</Text>
      </View>
      <View style={{ height: 22, borderRadius: radius.pill, borderWidth: border, borderColor: color.ink, backgroundColor: color.white, overflow: "hidden" }}>
        <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, borderRightWidth: border, borderColor: color.ink }, fill]} />
        {/* the line you need to cross */}
        <View style={{ position: "absolute", left: `${(goal / max) * 100}%`, top: -2, bottom: -2, width: 3, backgroundColor: color.ink }} />
      </View>
    </View>
  );
}

function Burst({ size }: { size: number }) {
  const s = useSharedValue(0);
  const r = useSharedValue(-20);
  useEffect(() => {
    s.set(withDelay(230, withSequence(withSpring(1.25, { damping: 5, stiffness: 300 }), withTiming(1, { duration: 200 }))));
    r.set(withDelay(230, withTiming(12, { duration: 900 })));
  }, [s, r]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }, { rotate: `${r.value}deg` }] }));
  // 12-point starburst
  const pts = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const rr = i % 2 === 0 ? 50 : 32;
    return `${50 + Math.cos(a) * rr},${50 + Math.sin(a) * rr}`;
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Path d={`M${pts.join(" L")} Z`} fill={color.sunshine} stroke={color.ink} strokeWidth={2.5} strokeLinejoin="round" />
      </Svg>
    </Animated.View>
  );
}

/** Two faces fly in from the sides, clink in the middle (starburst + haptic), settle. */
export function PairMoment({
  me,
  them,
}: {
  me: { name: string; avatarUrl?: string | null };
  them: { name: string; avatarUrl?: string | null };
}) {
  const face = 104;
  const left = useSharedValue(-220);
  const right = useSharedValue(220);
  const tiltL = useSharedValue(-30);
  const tiltR = useSharedValue(30);
  useEffect(() => {
    const hit = Easing.in(Easing.cubic);
    left.set(withSequence(withTiming(-30, { duration: 240, easing: hit }), withSpring(-52, { damping: 7, stiffness: 180 })));
    right.set(withSequence(withTiming(30, { duration: 240, easing: hit }), withSpring(52, { damping: 7, stiffness: 180 })));
    tiltL.set(withSequence(withTiming(-8, { duration: 240 }), withSpring(-10, { damping: 6 })));
    tiltR.set(withSequence(withTiming(8, { duration: 240 }), withSpring(10, { damping: 6 })));
  }, [left, right, tiltL, tiltR]);
  const ls = useAnimatedStyle(() => ({ transform: [{ translateX: left.value }, { rotate: `${tiltL.value}deg` }] }));
  const rs = useAnimatedStyle(() => ({ transform: [{ translateX: right.value }, { rotate: `${tiltR.value}deg` }] }));
  return (
    <View style={{ height: face + 70, alignSelf: "stretch", alignItems: "center", justifyContent: "center" }}>
      <Burst size={face * 1.6} />
      <Animated.View style={[{ position: "absolute" }, ls]}>
        <Avatar uri={me.avatarUrl} name={me.name} size={face} ring={color.tomato} shadow />
      </Animated.View>
      <Animated.View style={[{ position: "absolute" }, rs]}>
        <Avatar uri={them.avatarUrl} name={them.name} size={face} ring={color.sunshine} shadow />
      </Animated.View>
    </View>
  );
}
