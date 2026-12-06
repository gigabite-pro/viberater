// A face in a chunky ink ring. Photo when we have one, a warm initial when we don't.
// Blurred (2nd-degree, not vouched yet): the 8px tiny scaled up + frost + "?". The only
// place frost is allowed.
import { BlurView } from "expo-blur";
import { Image } from "expo-image";
import { Text, View, type StyleProp, type ViewStyle } from "react-native";
import { avatarSrc } from "@/lib/avatar";
import { border, color, font } from "@/theme";

const FALLBACKS = [color.sunshine, color.tomato, color.paperDeep, color.white];

function fallbackBg(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACKS[h % FALLBACKS.length];
}

export function Avatar({
  uri,
  name,
  size = 56,
  blurred,
  tiny,
  ring,
  shadow,
  style,
}: {
  uri?: string | null;
  name?: string | null;
  size?: number;
  blurred?: boolean;
  /** 8px data URL for blurred cards. */
  tiny?: string | null;
  /** Coloured outer ring (heat) drawn outside the ink border. */
  ring?: string;
  /** Solid offset ink shadow, like cards and buttons. */
  shadow?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const src = blurred ? avatarSrc(tiny) : avatarSrc(uri);
  const label = (name ?? "?").trim();
  const bg = blurred ? (ring ?? color.grey) : fallbackBg(label);
  const ringW = ring ? Math.max(3, Math.round(size * 0.06)) : 0;
  const outer = size + ringW * 2;
  const off = shadow ? Math.max(2, Math.round(size * 0.05)) : 0;

  return (
    <View style={[{ width: outer + off, height: outer + off }, style]}>
      {shadow ? (
        <View style={{ position: "absolute", left: off, top: off, width: outer, height: outer, borderRadius: outer / 2, backgroundColor: color.ink }} />
      ) : null}
      <View
        style={{
          width: outer,
          height: outer,
          borderRadius: outer / 2,
          backgroundColor: ring ?? "transparent",
          borderWidth: ring ? border : 0,
          borderColor: color.ink,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={{
            width: size - (ring ? border * 2 : 0),
            height: size - (ring ? border * 2 : 0),
            borderRadius: size / 2,
            borderWidth: border,
            borderColor: color.ink,
            backgroundColor: bg,
            overflow: "hidden",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {src ? (
            <Image source={{ uri: src }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={250} />
          ) : !blurred ? (
            <Text style={{ fontFamily: font.black, fontSize: size * 0.44, color: bg === color.tomato ? color.white : color.ink, marginTop: -size * 0.04 }}>
              {label[0]?.toUpperCase() ?? "?"}
            </Text>
          ) : null}
          {blurred ? (
            <>
              <BlurView intensity={src ? 18 : 30} tint="light" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
              <Text style={{ fontFamily: font.black, fontSize: size * 0.42, color: color.ink, opacity: 0.85 }}>?</Text>
            </>
          ) : null}
        </View>
      </View>
    </View>
  );
}
