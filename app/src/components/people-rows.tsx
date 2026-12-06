// Detail rows shared by the People tab and the full-screen graph.
import { Pressable, ScrollView, Text, View } from "react-native";
import type { SecondDegreeMatch } from "@viberater/shared";
import { Avatar } from "@/components/avatar";
import { ScoreRing } from "@/components/motion";
import { Body, ChunkyButton } from "@/components/ui";
import type { Friend } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import type { Shared } from "@/lib/use-people";
import { border, color, font, heatColor, radius, space } from "@/theme";

export function FriendDetail({
  friend: f,
  shared,
  people,
  onPickPerson,
}: {
  friend: Friend;
  shared: Shared;
  /** Their 2nd-degree people (graph view): tap one to select it. */
  people?: SecondDegreeMatch[];
  onPickPerson?: (m: SecondDegreeMatch) => void;
}) {
  const lines = [...shared.items.map((x) => `You both love ${x}`), ...shared.interests];
  return (
    <View style={{ gap: space(3) }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
        <Avatar uri={f.avatarUrl} name={f.name} size={52} ring={color.sunshine} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: font.black, fontSize: 20, color: color.ink }}>You + {f.name}</Text>
          <Body muted style={{ fontSize: 13 }}>
            Connected by {f.source === "bump" ? "a bump" : f.source === "calendar" ? "your calendar" : f.source === "qr" ? "code" : f.source}
            {f.photoUrl ? " · 📸" : ""}
          </Body>
        </View>
        {typeof f.score === "number" ? <ScoreRing score={f.score} size={52} fill={heatColor(f.score)} /> : null}
      </View>
      <Body muted style={{ fontSize: 14 }}>
        {typeof f.score !== "number" ? "Sync your vibe to see how you two match." : lines.length ? lines.slice(0, 5).join(" · ") : "Different worlds. Great for intros."}
      </Body>
      {people && people.length > 0 ? (
        <View style={{ gap: space(2) }}>
          <Text style={{ fontFamily: font.bold, fontSize: 13, color: color.ink }}>
            {people.length} {people.length === 1 ? "person" : "people"} through {f.name}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space(2.5) }}>
            {people.map((m) => (
              <Pressable
                key={m.targetId}
                onPress={() => {
                  haptic.select();
                  onPickPerson?.(m);
                }}
                style={{ alignItems: "center", gap: 2, width: 54 }}
              >
                <Avatar uri={m.avatarUrl} tiny={m.avatarTiny} blurred={!m.targetName} name={m.targetName} size={44} ring={heatColor(m.score)} />
                <Text style={{ fontFamily: font.monoBold, fontSize: 11, color: color.ink }}>{m.score}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

export function VouchButton({ match: m, loading, onRequest }: { match: SecondDegreeMatch; loading: boolean; onRequest: () => void }) {
  if (m.introState === null || m.introState === "DECLINED") {
    return (
      <ChunkyButton
        title={m.introState === "DECLINED" ? `${m.bridgeName} passed. Ask again?` : `Ask ${m.bridgeName} to vouch`}
        small
        loading={loading}
        onPress={onRequest}
      />
    );
  }
  if (m.introState === "PENDING_BRIDGE") return <ChunkyButton title={`Waiting on ${m.bridgeName}…`} small disabled />;
  return <ChunkyButton title="Introduced. Check your texts" variant="sunshine" small onPress={() => haptic.select()} />;
}

/** Compact match summary + vouch action. */
export function MatchRow({ match: m, loading, onRequest }: { match: SecondDegreeMatch; loading: boolean; onRequest: () => void }) {
  const revealed = Boolean(m.targetName);
  return (
    <View style={{ gap: space(3) }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
        <Avatar uri={m.avatarUrl} tiny={m.avatarTiny} blurred={!revealed} name={m.targetName} size={52} ring={heatColor(m.score)} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: font.black, fontSize: 20, color: color.ink }}>{revealed ? m.targetName : "Someone you’d like"}</Text>
          <Body muted style={{ fontSize: 13 }}>via {m.bridgeName}{m.warm ? " · 📸 warm intro" : ""}</Body>
        </View>
        <ScoreRing score={m.score} size={52} fill={heatColor(m.score)} />
      </View>
      <VouchButton match={m} loading={loading} onRequest={onRequest} />
    </View>
  );
}

export function Legend({ dot, label, ring }: { dot: string; label: string; ring?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space(1.5) }}>
      <View style={{ width: 12, height: 12, borderRadius: ring ? radius.sm : 6, backgroundColor: dot, borderWidth: border, borderColor: color.ink }} />
      <Text style={{ fontFamily: font.bold, fontSize: 12, color: color.ink }}>{label}</Text>
    </View>
  );
}
