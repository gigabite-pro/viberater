// Small motion primitives: things that react to your thumb.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Animated, { useAnimatedProps, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { border, color, font } from "@/theme";
import { haptic } from "@/lib/haptics";

const SPRING = { damping: 14, stiffness: 260, mass: 0.7 };

/**
 * Press and it tips toward your thumb in 3D (like a card being pushed at that spot),
 * then springs back. Wrap cards with it.
 */
export function PressTilt({
  children,
  onPress,
  onLongPress,
  max = 9,
  style,
  disabled,
}: {
  children: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  max?: number;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  const rx = useSharedValue(0);
  const ry = useSharedValue(0);
  const s = useSharedValue(1);
  const size = useRef({ w: 1, h: 1 });

  const anim = useAnimatedStyle(() => ({
    transform: [{ perspective: 800 }, { rotateX: `${rx.value}deg` }, { rotateY: `${ry.value}deg` }, { scale: s.value }],
  }));

  return (
    <Pressable
      disabled={disabled}
      onLayout={(e) => (size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      onPressIn={(e) => {
        const { locationX, locationY } = e.nativeEvent;
        const nx = (locationX / size.current.w) * 2 - 1; // -1 .. 1
        const ny = (locationY / size.current.h) * 2 - 1;
        rx.set(withSpring(-ny * max, SPRING));
        ry.set(withSpring(nx * max, SPRING));
        s.set(withSpring(0.97, SPRING));
      }}
      onPressOut={() => {
        rx.set(withSpring(0, { damping: 16, stiffness: 180 }));
        ry.set(withSpring(0, { damping: 16, stiffness: 180 }));
        s.set(withSpring(1, { damping: 16, stiffness: 180 }));
      }}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
    >
      <Animated.View style={[anim, style]}>{children}</Animated.View>
    </Pressable>
  );
}

/** A number that rolls up to its value (Spotify Wrapped style), with a tick of haptics at the end. */
export function CountUp({
  value,
  duration = 900,
  delay = 0,
  style,
  tick,
}: {
  value: number;
  duration?: number;
  delay?: number;
  style?: StyleProp<TextStyle>;
  tick?: boolean;
}) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    let raf = 0;
    const start = from.current;
    let t0 = 0;
    const timer = setTimeout(() => {
      const step = (now: number) => {
        if (!t0) t0 = now;
        const p = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        const v = Math.round(start + (value - start) * eased);
        setShown(v);
        if (p < 1) raf = requestAnimationFrame(step);
        else {
          from.current = value;
          if (tick && value !== start) haptic.tick();
        }
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [value, duration, delay, tick]);
  return <Text style={style}>{shown}</Text>;
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Score in a heat ring that fills up as it counts. */
export function ScoreRing({ score, size = 62, fill, delay = 0 }: { score: number; size?: number; fill: string; delay?: number }) {
  const sw = Math.max(5, size * 0.11);
  const r = (size - sw) / 2 - 1;
  const c = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => {
    const t = setTimeout(() => (p.set(withTiming(score / 100, { duration: 900 })), delay));
    return () => clearTimeout(t);
  }, [score, delay, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r + sw / 2} fill={color.white} stroke={color.ink} strokeWidth={border} />
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color.paperDeep} strokeWidth={sw} />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={fill}
          strokeWidth={sw}
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          animatedProps={props}
        />
        <Circle cx={size / 2} cy={size / 2} r={r - sw / 2} fill="none" stroke={color.ink} strokeWidth={1.5} />
      </Svg>
      <CountUp value={score} delay={delay} style={{ fontFamily: font.monoBold, fontSize: size * 0.32, color: color.ink }} />
    </View>
  );
}
