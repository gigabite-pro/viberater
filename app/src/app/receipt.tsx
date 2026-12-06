// Privacy Receipt: exactly what the server keeps about you.
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { INTERESTS, interestLabel, isInterestSlug } from "@viberater/shared";
import { Puck } from "@/components/puck";
import { Body, Card, ChunkyButton, Mono, Title } from "@/components/ui";
import { api, type Receipt } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { useSession } from "@/lib/session";
import { color, font, space } from "@/theme";

export default function ReceiptScreen() {
  const { session } = useSession();
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  useEffect(() => haptic.success(), []);
  useEffect(() => {
    api.me().then((m) => setReceipt(m.receipt)).catch(() => {});
  }, []);

  const vibe = receipt?.vibe ?? [];
  const max = Math.max(0.01, ...vibe);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.paper }}>
      <ScrollView contentContainerStyle={{ padding: space(6), gap: space(5) }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space(4) }}>
          <Puck mood="cheer" size={80} />
          <View style={{ flex: 1 }}>
            <Title style={{ fontSize: 30 }}>Privacy receipt</Title>
            <Body muted>Everything we store about your taste. That’s the whole list.</Body>
          </View>
        </View>

        <Card>
          <View style={{ gap: space(3) }}>
            <Row label="Vibe vector" value={`${vibe.length} numbers`} />
            <View style={{ flexDirection: "row", alignItems: "flex-end", height: 64, gap: 2 }}>
              {(vibe.length ? vibe : INTERESTS.map(() => 0)).map((v, i) => (
                <View
                  key={i}
                  style={{
                    flex: 1,
                    height: Math.max(3, (v / max) * 64),
                    backgroundColor: v > 0.3 ? color.tomato : v > 0 ? color.sunshine : color.paperDeep,
                    borderRadius: 2,
                  }}
                />
              ))}
            </View>
            <Mono style={{ color: color.greyDeep }} >
              [{vibe.slice(0, 6).map((v) => v.toFixed(2)).join(", ")}{vibe.length > 6 ? ", …" : ""}]
            </Mono>
          </View>
        </Card>

        <Card>
          <View style={{ gap: space(3) }}>
            <Row label="Interest tags" value={`${receipt?.tags.length ?? 0}`} />
            <Body>{receipt?.tags.filter(isInterestSlug).map(interestLabel).join(" · ") || "—"}</Body>
          </View>
        </Card>

        <Card>
          <View style={{ gap: space(2) }}>
            <Row label="Hashed artists" value={`${receipt?.entityHashes ?? 0}`} />
            <Body muted style={{ fontSize: 14 }}>
              {receipt?.rawDataStored
                ? "One-way fingerprints, salted again on the server, used for matching. Your synced list is saved too (below)."
                : "One-way fingerprints, salted again on the server. We can tell two people share one. We can’t tell which."}
            </Body>
            {session?.items.length ? (
              <Mono style={{ color: color.greyDeep }}>
                {receipt?.rawDataStored ? "Your items" : "Only this phone knows"}: {session.items.join(", ")}
              </Mono>
            ) : null}
          </View>
        </Card>

        <Card bg={color.ink}>
          <Text style={{ fontFamily: font.black, fontSize: 18, color: color.paper }}>
            {receipt?.rawDataStored && receipt.synced
              ? `Saved from your sync: ${receipt.synced.artists} artists · ${receipt.synced.tracks} songs · ${receipt.synced.channels} channels`
              : "Raw listening history stored: none"}
          </Text>
        </Card>

        <ChunkyButton title="Let’s go bump someone" onPress={() => router.replace("/bump")} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
      <Text style={{ fontFamily: font.bold, fontSize: 16, color: color.ink }}>{label}</Text>
      <Mono style={{ fontSize: 15 }}>{value}</Mono>
    </View>
  );
}
