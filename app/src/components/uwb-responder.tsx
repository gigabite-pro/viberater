// Mounted once at the root: while the app is open, answers whoever at my event is looking for
// me with UWB (lib/uwb useUwbResponder), and shows a small pill so I know it's happening.
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/lib/session";
import { useUwbResponder } from "@/lib/uwb";
import { color, font, space } from "@/theme";

export function UwbResponder() {
  const { session } = useSession();
  const finder = useUwbResponder(!!session && session.onboarded !== false);
  const insets = useSafeAreaInsets();
  if (!finder) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: insets.top + space(1), left: 0, right: 0, alignItems: "center" }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: space(2),
          paddingHorizontal: space(4),
          paddingVertical: space(2),
          borderRadius: 999,
          borderWidth: 2,
          borderColor: color.ink,
          backgroundColor: color.sunshine,
        }}
      >
        <Text style={{ fontSize: 15 }}>📡</Text>
        <Text style={{ fontFamily: font.bold, fontSize: 14, color: color.ink }}>{finder} is finding you</Text>
      </View>
    </View>
  );
}
