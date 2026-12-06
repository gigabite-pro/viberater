// Your Vibe-Rater as a collectible trading card. Drag to tilt it in 3D (a foil sheen and
// a glare follow your thumb), tilt the phone and it leans, tap to flip it over to your
// code and vibe fingerprint. Tap the camera badge to change your photo.
//
// The gesture is a PanResponder writing straight into refs and shared values (it lives
// outside React's render cycle), which trips React Compiler's purity rules: opt out.
/* eslint-disable react-hooks/refs, react-hooks/purity */
"use no memo";
import { Accelerometer } from "expo-sensors";
import { useEffect, useMemo, useRef, type ComponentRef } from "react";
import { PanResponder, Text, useWindowDimensions, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Pattern, RadialGradient, Rect, Stop } from "react-native-svg";
import { INTERESTS } from "@viberater/shared";
import { Avatar } from "@/components/avatar";
import { CountUp } from "@/components/motion";
import { Puck } from "@/components/puck";
import { border, color, font, radius, space } from "@/theme";
import { haptic } from "@/lib/haptics";

const MAX_TILT = 16;
const SPRING_BACK = { damping: 10, stiffness: 140, mass: 0.9 };

export interface VibeCardProps {
  name: string;
  username: string;
  ig?: string | null;
  avatarUrl?: string | null;
  tags: string[];
  vibe: number[] | null;
  stats: { friends: number; matches: number; vibes: number };
  discoverable: boolean;
  onEditPhoto: () => void;
  /** True while a finger is on the card (parent should stop scrolling). */
  onInteract?: (active: boolean) => void;
}

const CATEGORY_COLOR = { music: color.tomato, content: color.sunshine, irl: color.paper } as const;

/** A short, stable "card number" from the username. */
function cardNo(username: string): string {
  let h = 7;
  for (const ch of username) h = (h * 131 + ch.charCodeAt(0)) % 9973;
  return String(h).padStart(4, "0");
}

export function VibeCard(props: VibeCardProps) {
  const { width: screenW } = useWindowDimensions();
  const W = Math.min(screenW - space(12) - 6, 330);
  const H = Math.round(W * 1.38);

  const rx = useSharedValue(0); // finger tilt
  const ry = useSharedValue(0);
  const gx = useSharedValue(0); // phone tilt
  const gy = useSharedValue(0);
  const flip = useSharedValue(0); // 0 front, 180 back
  const glareX = useSharedValue(0.5);
  const glareY = useSharedValue(0.3);
  const lift = useSharedValue(1);
  const flipped = useRef(false);
  const touching = useRef(false);
  const locked = useRef(false);
  const start = useRef({ x: 0, y: 0, t: 0 });
  // Where the card sits on screen. nativeEvent.locationX/Y are relative to whichever child was
  // touched (the camera icon, a label…), so hit-testing uses page coords minus this origin.
  const root = useRef<ComponentRef<typeof View>>(null);
  const origin = useRef({ x: 0, y: 0 });
  const startPage = useRef({ x: 0, y: 0 });
  const hasPhoto = useRef(Boolean(props.avatarUrl));
  hasPhoto.current = Boolean(props.avatarUrl);
  const onInteract = useRef(props.onInteract);
  const onEditPhoto = useRef(props.onEditPhoto);
  onInteract.current = props.onInteract;
  onEditPhoto.current = props.onEditPhoto;

  // The phone's own tilt makes the card lean (and the foil shimmer) even untouched.
  useEffect(() => {
    Accelerometer.setUpdateInterval(60);
    const smooth = { x: 0, y: -0.6 };
    const glide = { duration: 90, easing: Easing.linear };
    const sub = Accelerometer.addListener(({ x, y }) => {
      if (touching.current) return;
      // Low-pass the sensor so hand tremor doesn't jitter the card, and ignore tiny drift.
      smooth.x += (x - smooth.x) * 0.12;
      smooth.y += (y - smooth.y) * 0.12;
      const tx = Math.abs(smooth.x) < 0.03 ? 0 : Math.max(-1, Math.min(1, smooth.x));
      const ty = Math.max(-1, Math.min(1, smooth.y + 0.6));
      gx.set(withTiming(tx * 5, glide));
      gy.set(withTiming(ty * -4, glide));
      glareX.set(withTiming(0.5 + tx * 0.4, glide));
      glareY.set(withTiming(0.35 - ty * 0.35, glide));
    });
    return () => sub.remove();
  }, [gx, gy, glareX, glareY]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        // Vertical swipes still scroll the page; a sideways drag locks it and tilts the card.
        onPanResponderTerminationRequest: () => !locked.current,
        onPanResponderGrant: (e) => {
          touching.current = true;
          locked.current = false;
          start.current = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY, t: Date.now() };
          startPage.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
          root.current?.measureInWindow((x: number, y: number) => {
            origin.current = { x, y };
          });
          lift.set(withSpring(1.035, { damping: 12, stiffness: 220 }));
          haptic.tick();
        },
        onPanResponderMove: (_, g) => {
          if (!locked.current && Math.abs(g.dx) > 8 && Math.abs(g.dx) >= Math.abs(g.dy)) {
            locked.current = true;
            onInteract.current?.(true);
          }
          const nx = Math.max(-1, Math.min(1, ((start.current.x + g.dx) / W) * 2 - 1));
          const ny = Math.max(-1, Math.min(1, ((start.current.y + g.dy) / H) * 2 - 1));
          const dir = flipped.current ? -1 : 1;
          ry.set(nx * MAX_TILT * dir);
          rx.set(-ny * MAX_TILT);
          glareX.set((nx + 1) / 2);
          glareY.set((ny + 1) / 2);
        },
        onPanResponderRelease: (_, g) => {
          touching.current = false;
          onInteract.current?.(false);
          lift.set(withSpring(1, SPRING_BACK));
          rx.set(withSpring(0, SPRING_BACK));
          ry.set(withSpring(0, SPRING_BACK));
          const tap = Math.abs(g.dx) < 8 && Math.abs(g.dy) < 8 && Date.now() - start.current.t < 350;
          if (!tap) return;
          // Camera badge (front, bottom-right corner of the photo window) changes the photo,
          // and so does tapping the empty photo window ("Add your face").
          const x = startPage.current.x - origin.current.x;
          const y = startPage.current.y - origin.current.y;
          const pad = space(3.5) - 1;
          const win = { left: pad, top: pad + 30, right: pad + (W - space(7)), bottom: pad + 30 + photoH(W) };
          const badge = { x: win.right - 8 - 20, y: win.bottom - 8 - 20 };
          const inWindow = x >= win.left && x <= win.right && y >= win.top && y <= win.bottom;
          if (!flipped.current && (Math.hypot(x - badge.x, y - badge.y) < 40 || (inWindow && !hasPhoto.current))) {
            haptic.select();
            onEditPhoto.current();
            return;
          }
          flipped.current = !flipped.current;
          flip.set(withSpring(flipped.current ? 180 : 0, { damping: 13, stiffness: 110, mass: 1 }));
          haptic.select();
        },
        onPanResponderTerminate: () => {
          touching.current = false;
          onInteract.current?.(false);
          lift.set(withSpring(1, SPRING_BACK));
          rx.set(withSpring(0, SPRING_BACK));
          ry.set(withSpring(0, SPRING_BACK));
        },
      }),
    [W, H, rx, ry, flip, glareX, glareY, lift],
  );

  const frontStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 1100 },
      { scale: lift.value },
      { rotateX: `${rx.value + gy.value}deg` },
      { rotateY: `${ry.value + gx.value + flip.value}deg` },
    ],
  }));
  const backStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 1100 },
      { scale: lift.value },
      { rotateX: `${rx.value + gy.value}deg` },
      { rotateY: `${ry.value + gx.value + flip.value + 180}deg` },
    ],
  }));

  return (
    <View
      ref={root}
      onLayout={() => root.current?.measureInWindow((x: number, y: number) => (origin.current = { x, y }))}
      style={{ width: W + 8, height: H + 10, alignSelf: "center" }}
      {...pan.panHandlers}
    >
      {/* Each face carries its own solid ink shadow, so card + shadow tilt as one chunky
          object (a separate flat shadow can't follow a 3D tilt). The back's shadow sits on
          the left because that face is turned 180°. */}
      <Animated.View style={[{ position: "absolute", width: W + 6, height: H + 6, backfaceVisibility: "hidden" }, frontStyle]}>
        <View style={{ position: "absolute", left: 6, top: 6, width: W, height: H, borderRadius: radius.lg + 4, backgroundColor: color.ink }} />
        <Front {...props} W={W} H={H} glareX={glareX} glareY={glareY} />
      </Animated.View>
      <Animated.View style={[{ position: "absolute", width: W + 6, height: H + 6, backfaceVisibility: "hidden" }, backStyle]}>
        <View style={{ position: "absolute", left: 0, top: 6, width: W, height: H, borderRadius: radius.lg + 4, backgroundColor: color.ink }} />
        <View style={{ marginLeft: 6 }}>
          <Back {...props} W={W} H={H} glareX={glareX} glareY={glareY} />
        </View>
      </Animated.View>
    </View>
  );
}

const photoH = (W: number) => Math.round((W - space(7)) * 0.72);

function Sheen({ W, H, glareX, glareY, strength = 1 }: { W: number; H: number; glareX: SharedValue<number>; glareY: SharedValue<number>; strength?: number }) {
  // A diagonal foil band (tomato -> sunshine -> white) that slides with the tilt, plus a
  // soft white glare under your thumb. Our colours, not a rainbow.
  const band = useAnimatedStyle(() => ({
    transform: [{ translateX: (glareX.value - 0.5) * W * 1.6 - W * 0.5 }, { translateY: (glareY.value - 0.5) * H * 0.6 - H * 0.5 }],
  }));
  const glare = useAnimatedStyle(() => ({
    transform: [{ translateX: glareX.value * W - W * 0.6 }, { translateY: glareY.value * H - W * 0.6 }],
  }));
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
      <Animated.View style={[{ position: "absolute", width: W * 2, height: H * 2, opacity: 0.38 * strength }, band]}>
        <Svg width={W * 2} height={H * 2}>
          <Defs>
            <LinearGradient id="foil" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0.38" stopColor={color.tomato} stopOpacity={0} />
              <Stop offset="0.44" stopColor={color.tomato} stopOpacity={0.45} />
              <Stop offset="0.48" stopColor={color.sunshine} stopOpacity={0.6} />
              <Stop offset="0.50" stopColor={color.white} stopOpacity={0.85} />
              <Stop offset="0.53" stopColor={color.sunshine} stopOpacity={0.5} />
              <Stop offset="0.60" stopColor={color.tomato} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={W * 2} height={H * 2} fill="url(#foil)" />
        </Svg>
      </Animated.View>
      <Animated.View style={[{ position: "absolute", width: W * 1.2, height: W * 1.2, opacity: 0.28 * strength }, glare]}>
        <Svg width={W * 1.2} height={W * 1.2}>
          <Defs>
            <RadialGradient id="glare" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={color.white} stopOpacity={0.9} />
              <Stop offset="1" stopColor={color.white} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={W * 0.6} cy={W * 0.6} r={W * 0.6} fill="url(#glare)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

type FaceProps = VibeCardProps & { W: number; H: number; glareX: SharedValue<number>; glareY: SharedValue<number> };

function Front({ W, H, name, username, ig, avatarUrl, tags, stats, glareX, glareY }: FaceProps) {
  const pw = W - space(7);
  const ph = photoH(W);
  return (
    <View style={{ width: W, height: H, borderRadius: radius.lg + 4, borderWidth: border + 1, borderColor: color.ink, backgroundColor: color.sunshine, overflow: "hidden", padding: space(3.5) - 1 }}>
      {/* halftone dots on the card stock */}
      <Svg width={W} height={H} style={{ position: "absolute" }}>
        <Defs>
          <Pattern id="dots" width={10} height={10} patternUnits="userSpaceOnUse">
            <Circle cx={2.5} cy={2.5} r={1.4} fill={color.ink} fillOpacity={0.09} />
          </Pattern>
        </Defs>
        <Rect x={0} y={0} width={W} height={H} fill="url(#dots)" />
      </Svg>

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: 26, marginBottom: 4 }}>
        <Text style={{ fontFamily: font.monoBold, fontSize: 11, color: color.ink, letterSpacing: 1.6 }}>VIBE-RATER</Text>
        <View style={{ paddingHorizontal: space(2), paddingVertical: 2, borderRadius: radius.pill, borderWidth: border, borderColor: color.ink, backgroundColor: color.white }}>
          <Text style={{ fontFamily: font.monoBold, fontSize: 11, color: color.ink }}>No. {cardNo(username)}</Text>
        </View>
      </View>

      <View style={{ width: pw, height: ph, borderRadius: radius.md, borderWidth: border, borderColor: color.ink, backgroundColor: color.paper, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
        {avatarUrl ? (
          <Avatar uri={avatarUrl} name={name} size={Math.max(pw, ph) * 1.5} style={{ position: "absolute", left: (pw - Math.max(pw, ph) * 1.5) / 2 - 2, top: (ph - Math.max(pw, ph) * 1.5) / 2 - 2 }} />
        ) : (
          <View style={{ alignItems: "center", gap: space(2) }}>
            <Puck mood="idle" size={Math.min(110, ph * 0.5)} />
            <Text style={{ fontFamily: font.black, fontSize: 16, color: color.ink }}>Add your face</Text>
          </View>
        )}
        {/* camera badge */}
        <View style={{ position: "absolute", right: 8, bottom: 8, width: 40, height: 40, borderRadius: 20, backgroundColor: color.tomato, borderWidth: border, borderColor: color.ink, alignItems: "center", justifyContent: "center" }}>
          <Svg width={22} height={22} viewBox="0 0 24 24">
            <Path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3v10H4z" fill={color.white} stroke={color.ink} strokeWidth={2} strokeLinejoin="round" />
            <Circle cx={12} cy={13.3} r={3.2} fill={color.sunshine} stroke={color.ink} strokeWidth={2} />
          </Svg>
        </View>
      </View>

      <View style={{ marginTop: space(2.5), gap: 2 }}>
        <Text numberOfLines={1} style={{ fontFamily: font.black, fontSize: 28, lineHeight: 31, color: color.ink, letterSpacing: -0.6 }}>
          {name || "You"}
        </Text>
        <Text style={{ fontFamily: font.mono, fontSize: 12, color: color.ink, opacity: 0.7 }}>
          {ig ? `@${ig} · ` : ""}code {username}
        </Text>
      </View>

      <View style={{ flexDirection: "row", gap: space(1.5), marginTop: space(2), flexWrap: "nowrap", overflow: "hidden" }}>
        {(tags.length ? tags : ["Vibe pending"]).slice(0, 3).map((t, i) => (
          <View key={t} style={{ paddingHorizontal: space(2), paddingVertical: 3, borderRadius: radius.pill, borderWidth: border, borderColor: color.ink, backgroundColor: i === 0 && tags.length ? color.tomato : color.white, flexShrink: 1 }}>
            <Text numberOfLines={1} style={{ fontFamily: font.bold, fontSize: 12, color: i === 0 && tags.length ? color.white : color.ink }}>{t}</Text>
          </View>
        ))}
      </View>

      <View style={{ position: "absolute", left: space(3.5) - 1, right: space(3.5) - 1, bottom: space(3), flexDirection: "row", borderTopWidth: border, borderColor: color.ink, paddingTop: space(2) }}>
        {([["Friends", stats.friends], ["Matches", stats.matches], ["Vibes", stats.vibes]] as const).map(([label, n], i) => (
          <View key={label} style={{ flex: 1, alignItems: "center", borderLeftWidth: i ? border : 0, borderColor: color.ink }}>
            <CountUp value={n} delay={250 + i * 120} style={{ fontFamily: font.monoBold, fontSize: 20, color: color.ink }} />
            <Text style={{ fontFamily: font.bold, fontSize: 11, color: color.ink, opacity: 0.75 }}>{label}</Text>
          </View>
        ))}
      </View>

      <Sheen W={W} H={H} glareX={glareX} glareY={glareY} />
    </View>
  );
}

function Back({ W, H, username, vibe, discoverable, glareX, glareY }: FaceProps) {
  const bars = useMemo(() => {
    const v = vibe ?? [];
    const max = Math.max(0.0001, ...v);
    return INTERESTS.map((it, i) => ({ h: v.length ? Math.max(0.06, (v[i] ?? 0) / max) : 0.06 + ((i * 37) % 11) / 40, c: CATEGORY_COLOR[it.category] }));
  }, [vibe]);
  const bw = (W - space(10)) / bars.length;
  const bh = 92;
  return (
    <View style={{ width: W, height: H, borderRadius: radius.lg + 4, borderWidth: border + 1, borderColor: color.ink, backgroundColor: color.ink, overflow: "hidden", padding: space(5), justifyContent: "space-between" }}>
      {/* radar rings */}
      <Svg width={W} height={H} style={{ position: "absolute" }}>
        <G stroke={color.paper} strokeOpacity={0.08} strokeWidth={2} fill="none">
          {[0.25, 0.45, 0.65, 0.85].map((r) => (
            <Circle key={r} cx={W / 2} cy={H * 0.38} r={W * r} />
          ))}
        </G>
      </Svg>
      <View style={{ gap: space(1) }}>
        <Text style={{ fontFamily: font.monoBold, fontSize: 11, color: color.sunshine, letterSpacing: 1.6 }}>CAN I GET YOUR VIBE-RATER?</Text>
        <Text style={{ fontFamily: font.black, fontSize: 26, lineHeight: 29, color: color.paper }}>Bump phones, or punch in my code.</Text>
      </View>

      <View style={{ alignItems: "center", gap: space(1) }}>
        <Text style={{ fontFamily: font.mono, fontSize: 12, color: color.paper, opacity: 0.6 }}>MY CODE</Text>
        <View style={{ paddingHorizontal: space(4), paddingVertical: space(2), borderRadius: radius.md, borderWidth: border, borderColor: color.paper, backgroundColor: color.tomato }}>
          <Text style={{ fontFamily: font.monoBold, fontSize: 24, color: color.white, letterSpacing: 1 }}>{username}</Text>
        </View>
      </View>

      <View style={{ gap: space(2) }}>
        <Svg width={W - space(10)} height={bh}>
          <Line x1={0} y1={bh - 1} x2={W - space(10)} y2={bh - 1} stroke={color.paper} strokeOpacity={0.4} strokeWidth={2} />
          {bars.map((b, i) => (
            <Rect key={i} x={i * bw + bw * 0.15} y={bh - 2 - b.h * (bh - 4)} width={bw * 0.7} height={b.h * (bh - 4)} rx={bw * 0.3} fill={b.c} />
          ))}
        </Svg>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ fontFamily: font.mono, fontSize: 11, color: color.paper, opacity: 0.7 }}>{vibe ? "My vibe fingerprint · 48 dims" : "Vibe pending"}</Text>
          <Text style={{ fontFamily: font.monoBold, fontSize: 11, color: discoverable ? color.sunshine : color.grey }}>{discoverable ? "INTROS ON" : "INTROS OFF"}</Text>
        </View>
        <View style={{ flexDirection: "row", gap: space(3) }}>
          {(["music", "content", "irl"] as const).map((k) => (
            <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: CATEGORY_COLOR[k] }} />
              <Text style={{ fontFamily: font.bold, fontSize: 11, color: color.paper }}>{k === "irl" ? "IRL" : k[0].toUpperCase() + k.slice(1)}</Text>
            </View>
          ))}
        </View>
      </View>
      <Sheen W={W} H={H} glareX={glareX} glareY={glareY} strength={0.45} />
    </View>
  );
}
