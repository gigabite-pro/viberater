import { type ReactNode } from "react";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { border, color, font, heatColor, radius, shadowOffset, space } from "@/theme";
import { OFFER_BADGE } from "@viberater/shared";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sounds";

type Variant = "tomato" | "ink" | "paper" | "sunshine";

const variantStyle: Record<Variant, { bg: string; fg: string }> = {
  tomato: { bg: color.tomato, fg: color.white },
  ink: { bg: color.ink, fg: color.paper },
  paper: { bg: color.white, fg: color.ink },
  sunshine: { bg: color.sunshine, fg: color.ink },
};

/** Chunky press-down button: 2px ink border + solid offset shadow that sinks on press and springs back. */
export function ChunkyButton({
  title,
  onPress,
  variant = "tomato",
  disabled,
  loading,
  small,
  style,
  icon,
}: {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  icon?: ReactNode;
}) {
  const v = variantStyle[variant];
  const off = disabled ? 0 : shadowOffset;
  const press = useSharedValue(0);
  const face = useAnimatedStyle(() => ({
    transform: [{ translateX: press.value * off }, { translateY: press.value * off }],
  }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled || loading}
      onPressIn={() => {
        press.set(withTiming(1, { duration: 55 }));
        haptic.tap();
        sound.tick();
      }}
      onPressOut={() => {
        press.set(withSpring(0, { damping: 14, stiffness: 420, mass: 0.6 }));
      }}
      onPress={onPress}
      style={[{ paddingBottom: off, paddingRight: off }, style]}
    >
      <View
        style={{
          position: "absolute",
          top: off,
          left: off,
          right: 0,
          bottom: 0,
          backgroundColor: color.ink,
          borderRadius: radius.md,
        }}
      />
      <Animated.View
        style={[
          {
            backgroundColor: disabled ? color.paperDeep : v.bg,
            borderWidth: border,
            borderColor: disabled ? color.grey : color.ink,
            borderRadius: radius.md,
            paddingVertical: small ? space(2.5) : space(4),
            paddingHorizontal: space(5),
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "row",
            gap: space(2),
          },
          face,
        ]}
      >
        {loading ? (
          <ActivityIndicator color={v.fg} />
        ) : (
          <>
            {icon}
            <Text
              style={{
                fontFamily: font.black,
                fontSize: small ? 15 : 18,
                color: disabled ? color.greyDeep : v.fg,
                letterSpacing: 0.2,
              }}
            >
              {title}
            </Text>
          </>
        )}
      </Animated.View>
    </Pressable>
  );
}

/** Paper card with ink border and offset shadow. */
export function Card({
  children,
  style,
  bg = color.white,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  bg?: string;
}) {
  return (
    <View style={[{ paddingBottom: shadowOffset, paddingRight: shadowOffset }, style]}>
      <View
        style={{
          position: "absolute",
          top: shadowOffset,
          left: shadowOffset,
          right: 0,
          bottom: 0,
          backgroundColor: color.ink,
          borderRadius: radius.lg,
        }}
      />
      <View
        style={{
          backgroundColor: bg,
          borderWidth: border,
          borderColor: color.ink,
          borderRadius: radius.lg,
          padding: space(4),
          overflow: "hidden",
        }}
      >
        {children}
      </View>
    </View>
  );
}

export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Text style={[{ fontFamily: font.black, fontSize: 34, lineHeight: 38, color: color.ink, letterSpacing: -0.8 }, style]}>
      {children}
    </Text>
  );
}

export function Body({ children, style, muted }: { children: ReactNode; style?: StyleProp<TextStyle>; muted?: boolean }) {
  return (
    <Text style={[{ fontFamily: font.medium, fontSize: 16, lineHeight: 22, color: muted ? color.greyDeep : color.ink }, style]}>
      {children}
    </Text>
  );
}

export function Mono({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[{ fontFamily: font.mono, fontSize: 13, color: color.ink }, style]}>{children}</Text>;
}

export function Field(props: TextInputProps & { label: string }) {
  const { label, style, ...rest } = props;
  return (
    <View style={{ gap: space(1.5) }}>
      <Text style={{ fontFamily: font.bold, fontSize: 14, color: color.ink }}>{label}</Text>
      <TextInput
        placeholderTextColor={color.grey}
        {...rest}
        style={[
          {
            fontFamily: font.medium,
            fontSize: 18,
            color: color.ink,
            backgroundColor: color.white,
            borderWidth: border,
            borderColor: color.ink,
            borderRadius: radius.md,
            paddingHorizontal: space(4),
            paddingVertical: space(3.5),
          },
          style,
        ]}
      />
    </View>
  );
}

/** Big mono score badge, coloured by heat. */
export function ScoreBadge({ score, size = 56 }: { score: number; size?: number }) {
  const bg = heatColor(score);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        borderWidth: border,
        borderColor: color.ink,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ fontFamily: font.monoBold, fontSize: size * 0.34, color: score >= 75 ? color.white : color.ink }}>
        {score}
      </Text>
    </View>
  );
}

export function Chip({ label, active, onPress, weight }: { label: string; active?: boolean; onPress?: () => void; weight?: number }) {
  const bg = !active ? color.white : weight === 3 ? color.tomato : weight === 2 ? color.sunshine : color.paperDeep;
  return (
    <Pressable
      onPress={() => {
        haptic.select();
        onPress?.();
      }}
      style={{
        paddingVertical: space(2),
        paddingHorizontal: space(3),
        borderRadius: radius.pill,
        borderWidth: border,
        borderColor: color.ink,
        backgroundColor: bg,
        flexDirection: "row",
        alignItems: "center",
        gap: space(1.5),
      }}
    >
      <Text style={{ fontFamily: font.bold, fontSize: 14, color: active && weight === 3 ? color.white : color.ink }}>{label}</Text>
      {active && weight ? (
        <Text style={{ fontFamily: font.monoBold, fontSize: 11, color: weight === 3 ? color.white : color.ink }}>
          {"●".repeat(weight)}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** "🎟️ 20% off for Vibe-Rater members" — the fan offer, same words everywhere (see shared/src/offer.ts). */
export function OfferBadge({ style, label }: { style?: StyleProp<ViewStyle>; label?: string }) {
  return (
    <View
      style={[
        {
          alignSelf: "flex-start",
          paddingVertical: space(1.5),
          paddingHorizontal: space(3),
          borderRadius: radius.pill,
          borderWidth: border,
          borderColor: color.ink,
          backgroundColor: color.sunshine,
        },
        style,
      ]}
    >
      <Text style={{ fontFamily: font.black, fontSize: 13, color: color.ink }}>{label ?? OFFER_BADGE}</Text>
    </View>
  );
}
