// Find My Vibe-Rater. An arrow (compass + GPS) and a distance to someone at the same event,
// hot/cold haptics that speed up as you close in, and "Flash their screen" for the last few
// metres indoors, where GPS is only good to ±10-30 m. In the dev build on two iPhone 11+,
// UWB mode (lib/uwb, Apple Nearby Interaction) takes over with ~10 cm distance and a real
// direction; Expo Go, the simulator and older phones stay on GPS.
import * as Location from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { Avatar } from "@/components/avatar";
import { BeaconOverlay, checkBeaconsNow } from "@/components/beacon-overlay";
import { ChunkyButton, Mono } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { formatUwb, useUwb, uwbCapabilities, uwbPulse, type UwbState } from "@/lib/uwb";
import { color, font, heatColor, space } from "@/theme";

type Spot = { lat: number; lng: number; accuracy: number | null };

const rad = (d: number) => (d * Math.PI) / 180;
function distanceM(a: Spot, b: Spot) {
  const R = 6371e3;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function bearingDeg(a: Spot, b: Spot) {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}
/** Hot/cold: how often to pulse (ms) and how hard, by distance. */
function pulseFor(d: number): { every: number; label: string; strong: boolean } {
  if (d > 80) return { every: 2200, label: "Cold", strong: false };
  if (d > 40) return { every: 1400, label: "Warmer", strong: false };
  if (d > 15) return { every: 800, label: "Warm", strong: false };
  if (d > 6) return { every: 450, label: "Hot", strong: true };
  return { every: 250, label: "Right here!", strong: true };
}

/** Dev line: what the UWB chip can do and where the session is. */
function uwbDebug(u: UwbState) {
  const c = uwbCapabilities();
  if (!c) return "UWB: no native module (Expo Go) · GPS";
  const bits = [
    `UWB ${c.supported ? "yes" : "no"}`,
    `dir ${c.direction ? "chip" : "cam-assist"}`,
    `cam ${u.cameraAssistance ? "on" : "off"}`,
    u.phase,
    `src ${u.dirSource ?? "none"}`,
  ];
  if (u.tracking) bits.push(`ar ${u.tracking}`);
  if (u.coach.length) bits.push(`needs ${u.coach.join("+")}`);
  return bits.join(" · ");
}

export default function Find() {
  const p = useLocalSearchParams<{ id: string; u?: string; name?: string; avatar?: string; score?: string; shared?: string }>();
  const name = p.name ?? "them";
  const score = Number(p.score ?? 0);
  const [me, setMe] = useState<Spot | null>(null);
  const [them, setThem] = useState<Spot | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [flashing, setFlashing] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const { height } = useWindowDimensions();
  // The ring scales with the screen so everything fits without scrolling.
  const ringSize = Math.round(Math.max(170, Math.min(240, height * 0.28)));
  const lastPing = useRef(0);
  const uwb = useUwb(p.id);

  // My position (pinged to the server so they can find me too) and compass heading.
  useEffect(() => {
    let pos: Location.LocationSubscription | null = null;
    let head: Location.LocationSubscription | null = null;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setNote("Location is off, so no arrow. Flash their screen instead.");
        return;
      }
      pos = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 2000, distanceInterval: 1 },
        (l) => {
          const spot = { lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy ?? null };
          setMe(spot);
          if (Date.now() - lastPing.current > 3000) {
            lastPing.current = Date.now();
            api.findPing(spot).catch(() => {});
          }
        },
      );
      head = await Location.watchHeadingAsync((h) => setHeading(h.trueHeading >= 0 ? h.trueHeading : h.magHeading));
    })();
    return () => {
      pos?.remove();
      head?.remove();
    };
  }, []);

  // Their position, every 3s.
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const r = await api.locate(p.id);
        if (!alive) return;
        setThem(r.location);
        setNote(r.location ? null : `${name} hasn't shared a spot yet. Try flashing their screen.`);
      } catch (e) {
        if (!alive) return;
        setNote(e instanceof ApiError && e.code === "not_at_same_event" ? `You and ${name} aren't checked in to the same event.` : "Can't reach the server.");
      }
    };
    void tick();
    const iv = setInterval(tick, 3000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [p.id, name]);

  const d = me && them ? distanceM(me, them) : null;
  const fuzz = Math.max(me?.accuracy ?? 0, them?.accuracy ?? 0);
  const close = d !== null && d <= Math.max(fuzz, 8);

  // UWB mode: fresh chip readings drive the screen. Before we give up on their phone
  // (~10s), show "Waiting…" instead of a GPS guess; after that, GPS until UWB shows up.
  const ranging = uwb.phase === "ranging" && uwb.distance !== null;
  const uwbPending = !ranging && !uwb.gaveUp && (uwb.phase === "waiting" || uwb.phase === "connecting");
  const ud = ranging ? uwb.distance : null;
  const pulse = ud !== null ? uwbPulse(ud) : uwbPending ? null : d !== null ? pulseFor(d) : null;
  const noDirection = ranging && uwb.azimuthDeg === null;
  // One hint at a time, most useful first.
  const hint: { text: string; strong?: boolean } | null = ranging
    ? uwb.coach.includes("lighting")
      ? { text: "Too dark for the camera to help with direction. Find some light.", strong: true }
      : noDirection || uwb.coach.length
        ? {
            text: uwb.cameraAssistance
              ? "For the arrow: hold your phone up in front of you and sweep it slowly left and right."
              : "For the arrow: point the top of your phone around slowly.",
            strong: true,
          }
        : uwb.vertical === "above"
          ? { text: `${name} is above you.` }
          : uwb.vertical === "below"
            ? { text: `${name} is below you.` }
            : null
    : uwbPending
      ? { text: `If Vibe-Rater is open on ${name}'s phone, it joins in on its own.` }
      : uwb.phase === "denied"
        ? { text: "For a precise arrow, turn on Nearby Interactions for Vibe-Rater in Settings." }
        : note
          ? { text: note }
          : uwb.gaveUp && uwb.phase === "connecting"
            ? { text: `Connecting to ${name}'s phone for a precise arrow…` }
            : uwb.gaveUp && uwb.phase === "waiting"
              ? { text: `${name}'s phone isn't answering (app closed or no UWB), so this is GPS.` }
              : fuzz > 20 && !close
                ? { text: `GPS is fuzzy indoors (±${Math.round(fuzz)} m). Flash their screen for the last bit.` }
                : null;

  // Hot/cold haptics.
  useEffect(() => {
    if (!pulse) return;
    const iv = setInterval(() => (pulse.strong ? haptic.bump() : haptic.tick()), pulse.every);
    return () => clearInterval(iv);
  }, [pulse?.every, pulse?.strong]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arrow: UWB azimuth (relative to the phone already), else bearing to them minus where
  // I'm facing. Animated the short way round.
  const angle = useSharedValue(0);
  const target = ranging
    ? uwb.azimuthDeg
    : !uwbPending && me && them && heading !== null
      ? bearingDeg(me, them) - heading
      : null;
  useEffect(() => {
    if (target === null) return;
    const cur = angle.value;
    const delta = ((((target - cur) % 360) + 540) % 360) - 180;
    angle.set(withSpring(cur + delta, ranging ? { damping: 18, stiffness: 160 } : { damping: 14, stiffness: 90 }));
  }, [target, ranging, angle]);
  const arrow = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}deg` }] }));

  async function flash() {
    try {
      const r = await api.flash(p.id);
      setFlashing(true);
      haptic.success();
      setTimeout(() => setFlashing(false), r.seconds * 1000);
    } catch {
      haptic.error();
      setNote("Couldn't flash their screen.");
    }
  }

  const ring = pulse?.strong ? color.tomato : color.sunshine;
  const showClose = ranging ? ud !== null && ud < 0.5 : !uwbPending && close;
  const big = ranging
    ? formatUwb(ud!)
    : uwbPending
      ? null
      : d === null
        ? "…"
        : close
          ? "Look around!"
          : `~${Math.round(d)} m`;

  const arrowSize = Math.round(ringSize * 0.56);
  const sub = ranging
    ? showClose
      ? "Right here. Bump!"
      : `${pulse?.label ?? ""} · UWB precise${noDirection ? "" : " · arrow on"}`
    : pulse
      ? close
        ? `within ~${Math.round(Math.max(fuzz, 8))} m · GPS`
        : `${pulse.label} · GPS`
      : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.paper }}>
      <BeaconOverlay />
      <View style={{ flex: 1, paddingHorizontal: space(5), paddingTop: space(2), paddingBottom: space(3), gap: space(3) }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
          <Avatar uri={p.avatar || null} name={name} size={44} ring={heatColor(score)} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ fontFamily: font.black, fontSize: 24, color: color.ink, letterSpacing: -0.5 }}>
              Find {name}
            </Text>
            <Text numberOfLines={1} style={{ fontFamily: font.regular, fontSize: 13, color: color.greyDeep }}>
              {score}% vibe{p.shared ? ` · ${p.shared}` : ""}
            </Text>
          </View>
          <Text onPress={() => router.back()} style={{ fontFamily: font.bold, fontSize: 17, color: color.greyDeep, padding: space(1) }}>
            Close
          </Text>
        </View>

        <View style={{ flex: 1, minHeight: 0, alignItems: "center", justifyContent: "center", gap: space(2) }}>
          <View
            style={{
              width: ringSize,
              height: ringSize,
              borderRadius: ringSize / 2,
              borderWidth: 6,
              borderColor: pulse ? ring : color.grey,
              backgroundColor: color.white,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {showClose ? (
              <Text style={{ fontSize: ringSize * 0.32 }}>{ranging ? "👋" : "👀"}</Text>
            ) : (
              <Animated.View style={[{ opacity: target === null || noDirection ? 0.18 : 1 }, arrow]}>
                <Svg width={arrowSize} height={arrowSize} viewBox="0 0 100 100">
                  <Path d="M50 6 L80 78 L50 62 L20 78 Z" fill={color.ink} stroke={color.ink} strokeWidth={4} strokeLinejoin="round" />
                </Svg>
              </Animated.View>
            )}
          </View>
          {big ? (
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: ranging ? font.monoBold : font.black, fontSize: ranging ? 52 : 40, color: color.ink, marginTop: space(2) }}>
              {big}
            </Text>
          ) : (
            <Text style={{ fontFamily: font.black, fontSize: 22, color: color.ink, textAlign: "center", marginTop: space(2) }}>
              {uwb.phase === "connecting" ? `Connecting to ${name}'s phone…` : `Waiting for ${name}'s phone…`}
            </Text>
          )}
          {sub ? <Mono style={{ fontSize: 14 }}>{sub}</Mono> : null}
          <View style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: space(2) }}>
            {hint ? (
              <Text numberOfLines={2} style={{ textAlign: "center", fontSize: 14, lineHeight: 19, fontFamily: hint.strong ? font.bold : font.regular, color: hint.strong ? color.ink : color.greyDeep }}>
                {hint.text}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={{ gap: space(2) }}>
          <View style={{ flexDirection: "row", gap: space(2) }}>
            <ChunkyButton
              title={flashing ? "Flashing…" : "Flash screen"}
              variant="sunshine"
              disabled={flashing}
              style={{ flex: 1 }}
              onPress={() => void flash()}
            />
            <ChunkyButton title="Found! Bump" style={{ flex: 1 }} onPress={() => router.replace("/bump")} />
          </View>
          {__DEV__ ? (
            <View style={{ gap: space(2) }}>
              <Pressable onPress={() => setDevOpen((o) => !o)} hitSlop={8}>
                <Text numberOfLines={2} style={{ fontFamily: font.mono, fontSize: 10, textAlign: "center", color: color.greyDeep }}>
                  {uwbDebug(uwb)} {devOpen ? "▾" : "▸ dev"}
                </Text>
              </Pressable>
              {devOpen ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
                  <ChunkyButton
                    title="Dev: walks to you"
                    variant="paper"
                    small
                    style={{ flexGrow: 1 }}
                    onPress={() =>
                      api
                        .devPlace({ username: p.u ?? "", meters: 40, walk: true })
                        .then(() => setNote(null))
                        .catch(() => setNote("Dev: needs your location first."))
                    }
                  />
                  <ChunkyButton
                    title="Dev: 25 m away"
                    variant="paper"
                    small
                    style={{ flexGrow: 1 }}
                    onPress={() => api.devPlace({ username: p.u ?? "", meters: 25 }).catch(() => setNote("Dev: needs your location first."))}
                  />
                  <ChunkyButton
                    title="Dev: they flash me"
                    variant="paper"
                    small
                    style={{ flexGrow: 1 }}
                    onPress={() =>
                      api
                        .devPlace({ username: p.u ?? "", meters: 25, beaconMe: true })
                        .then(() => checkBeaconsNow())
                        .catch(() => setNote("Dev: needs your location first."))
                    }
                  />
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}
