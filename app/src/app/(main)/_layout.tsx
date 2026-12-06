import { Tabs } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, G, Line, Rect } from "react-native-svg";
import { Avatar } from "@/components/avatar";
import { useSession } from "@/lib/session";
import { border, color, font, radius, shadowOffset, space } from "@/theme";
import { haptic } from "@/lib/haptics";

const LABELS: Record<string, string> = { events: "Events", bump: "Bump", matches: "People", me: "Me" };

export default function MainLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.paper } }}
      tabBar={({ state, navigateToTab }) => <TabBar state={state} onPress={navigateToTab} />}
    >
      <Tabs.Screen name="events" />
      <Tabs.Screen name="bump" />
      <Tabs.Screen name="matches" />
      <Tabs.Screen name="me" />
    </Tabs>
  );
}

function BumpIcon({ c }: { c: string }) {
  return (
    <Svg width={26} height={26} viewBox="0 0 26 26">
      <G stroke={c} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none">
        <Rect x={3} y={9} width={8} height={14} rx={2.5} transform="rotate(-14 7 16)" />
        <Rect x={15} y={9} width={8} height={14} rx={2.5} transform="rotate(14 19 16)" />
        <Line x1={13} y1={2.5} x2={13} y2={5.5} />
        <Line x1={7.5} y1={4} x2={9} y2={6.5} />
        <Line x1={18.5} y1={4} x2={17} y2={6.5} />
      </G>
    </Svg>
  );
}

function TicketIcon({ c }: { c: string }) {
  return (
    <Svg width={26} height={26} viewBox="0 0 26 26">
      <G stroke={c} strokeWidth={2.2} strokeLinejoin="round" fill="none">
        <Rect x={3} y={7} width={20} height={12} rx={2.5} transform="rotate(-10 13 13)" />
        <Line x1={15} y1={6.5} x2={16.6} y2={18.4} strokeDasharray="2 2.4" transform="rotate(-10 13 13)" />
      </G>
    </Svg>
  );
}

function PeopleIcon({ c }: { c: string }) {
  return (
    <Svg width={26} height={26} viewBox="0 0 26 26">
      <G stroke={c} strokeWidth={2.2} strokeLinecap="round">
        <Line x1={9} y1={15} x2={19} y2={6} />
        <Line x1={9} y1={15} x2={20} y2={20} />
        <Line x1={19} y1={6} x2={20} y2={20} strokeDasharray="2 3" />
      </G>
      <Circle cx={9} cy={15} r={5} fill={c} />
      <Circle cx={19} cy={6} r={3.2} fill={c} />
      <Circle cx={20} cy={20} r={3.2} fill="none" stroke={c} strokeWidth={2.2} />
    </Svg>
  );
}

function TabBar({ state, onPress }: { state: { index: number; routes: { key: string; name: string }[] }; onPress: (routeKey: string) => void }) {
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const [width, setWidth] = useState(0);
  const pad = space(1.5);
  const tabW = width > 0 ? (width - pad * 2) / state.routes.length : 0;
  const x = useSharedValue(0);
  const squish = useSharedValue(1);

  useEffect(() => {
    if (!tabW) return;
    x.set(withSpring(state.index * tabW, { damping: 16, stiffness: 220, mass: 0.8 }));
    squish.set(withSequence(withTiming(1.06, { duration: 90 }), withSpring(1, { damping: 14, stiffness: 260 })));
  }, [state.index, tabW, x, squish]);

  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { scaleX: squish.value }] }));

  return (
    <View style={{ paddingHorizontal: space(4), paddingBottom: Math.max(insets.bottom - space(2), space(3)), paddingTop: space(2), backgroundColor: color.paper }}>
      <View style={{ paddingBottom: shadowOffset, paddingRight: shadowOffset }}>
        <View style={{ position: "absolute", top: shadowOffset, left: shadowOffset, right: 0, bottom: 0, backgroundColor: color.ink, borderRadius: radius.lg }} />
        <View
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={{
            flexDirection: "row",
            padding: pad,
            backgroundColor: color.white,
            borderWidth: border,
            borderColor: color.ink,
            borderRadius: radius.lg,
          }}
        >
          {tabW > 0 ? (
            <Animated.View
              style={[
                { position: "absolute", top: pad - border, left: pad - border, width: tabW, bottom: pad - border, backgroundColor: color.ink, borderRadius: radius.md },
                pill,
              ]}
            />
          ) : null}
          {state.routes.map((route, i) => {
            const active = state.index === i;
            const c = active ? color.paper : color.ink;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityLabel={LABELS[route.name] ?? route.name}
                accessibilityState={{ selected: active }}
                onPress={() => {
                  haptic.select();
                  onPress(route.key);
                }}
                style={{ flex: 1, paddingVertical: space(2), alignItems: "center", gap: 2 }}
              >
                <TabIcon active={active}>
                  {route.name === "events" ? (
                    <TicketIcon c={c} />
                  ) : route.name === "bump" ? (
                    <BumpIcon c={c} />
                  ) : route.name === "matches" ? (
                    <PeopleIcon c={c} />
                  ) : (
                    <Avatar uri={session?.avatarUrl} name={session?.name || "Me"} size={26} ring={active ? color.tomato : undefined} />
                  )}
                </TabIcon>
                <Text style={{ fontFamily: font.black, fontSize: 12, color: c, letterSpacing: 0.3 }}>{LABELS[route.name] ?? route.name}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

/** Icons hop when their tab becomes active. */
function TabIcon({ active, children }: { active: boolean; children: React.ReactNode }) {
  const y = useSharedValue(0);
  useEffect(() => {
    if (active) y.set(withSequence(withTiming(-3, { duration: 100 }), withSpring(0, { damping: 14, stiffness: 300 })));
  }, [active, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={[{ height: 28, justifyContent: "center" }, style]}>{children}</Animated.View>;
}
