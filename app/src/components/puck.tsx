// Puck: a round radar puck with eyes. Thinks during sync, cheers on a hot match,
// looks sad when a bump misses.
import { useEffect } from "react";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Ellipse, Path } from "react-native-svg";
import { color } from "@/theme";

export type PuckMood = "idle" | "thinking" | "cheer" | "sad" | "listening";

export function Puck({ mood = "idle", size = 140 }: { mood?: PuckMood; size?: number }) {
  const bob = useSharedValue(0);
  const spin = useSharedValue(0);
  const pop = useSharedValue(1);

  useEffect(() => {
    const speed = mood === "thinking" ? 450 : mood === "listening" ? 700 : 1400;
    const height = mood === "cheer" ? -16 : mood === "sad" ? 2 : -6;
    bob.value = withRepeat(
      withSequence(
        withTiming(height, { duration: speed, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: speed, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
    );
    spin.value = mood === "thinking" || mood === "listening"
      ? withRepeat(withTiming(360, { duration: mood === "thinking" ? 1400 : 2600, easing: Easing.linear }), -1)
      : withTiming(0);
    if (mood === "cheer") pop.value = withSequence(withTiming(1.18, { duration: 120 }), withSpring(1, { damping: 6 }));
  }, [mood, bob, spin, pop]);

  const bodyStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value }, { scale: pop.value }],
  }));
  const sweepStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));

  const fill = mood === "cheer" ? color.tomato : mood === "sad" ? color.grey : color.sunshine;
  const s = size;
  const eyeY = mood === "sad" ? 0.47 : 0.42;

  return (
    <Animated.View style={[{ width: s, height: s }, bodyStyle]}>
      <Svg width={s} height={s} viewBox="0 0 100 100">
        {/* body */}
        <Circle cx="52" cy="52" r="44" fill={color.ink} />
        <Circle cx="48" cy="48" r="44" fill={fill} stroke={color.ink} strokeWidth="3" />
        {/* radar rings */}
        <Circle cx="48" cy="48" r="30" fill="none" stroke={color.ink} strokeOpacity={0.18} strokeWidth="2" />
        <Circle cx="48" cy="48" r="16" fill="none" stroke={color.ink} strokeOpacity={0.18} strokeWidth="2" />
        {/* eyes */}
        {mood === "cheer" ? (
          <>
            <Path d="M30 44 Q36 36 42 44" stroke={color.ink} strokeWidth="4" fill="none" strokeLinecap="round" />
            <Path d="M54 44 Q60 36 66 44" stroke={color.ink} strokeWidth="4" fill="none" strokeLinecap="round" />
          </>
        ) : (
          <>
            <Ellipse cx="36" cy={eyeY * 100} rx="6" ry={mood === "thinking" ? 4 : 7.5} fill={color.ink} />
            <Ellipse cx="60" cy={eyeY * 100} rx="6" ry={mood === "thinking" ? 4 : 7.5} fill={color.ink} />
            <Circle cx="38" cy={eyeY * 100 - 2.5} r="2" fill={color.white} />
            <Circle cx="62" cy={eyeY * 100 - 2.5} r="2" fill={color.white} />
          </>
        )}
        {/* mouth */}
        {mood === "cheer" && <Path d="M34 60 Q48 76 62 60 Z" fill={color.ink} />}
        {mood === "sad" && <Path d="M38 68 Q48 60 58 68" stroke={color.ink} strokeWidth="3.5" fill="none" strokeLinecap="round" />}
        {(mood === "idle" || mood === "listening") && (
          <Path d="M40 62 Q48 68 56 62" stroke={color.ink} strokeWidth="3.5" fill="none" strokeLinecap="round" />
        )}
        {mood === "thinking" && <Circle cx="48" cy="64" r="3.5" fill={color.ink} />}
        {/* sad sweat drop */}
        {mood === "sad" && <Path d="M74 30 Q78 38 74 41 Q70 38 74 30 Z" fill={color.white} stroke={color.ink} strokeWidth="2" />}
      </Svg>
      {(mood === "thinking" || mood === "listening") && (
        <Animated.View
          pointerEvents="none"
          style={[{ position: "absolute", top: 0, left: 0, width: s * 0.96, height: s * 0.96 }, sweepStyle]}
        >
          <Svg width={s * 0.96} height={s * 0.96} viewBox="0 0 100 100">
            <Path d="M50 50 L50 8 A42 42 0 0 1 80 20 Z" fill={color.tomato} fillOpacity={0.35} />
          </Svg>
        </Animated.View>
      )}
    </Animated.View>
  );
}
