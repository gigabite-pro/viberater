// "People you've met": calendar co-attendees who already use Vibe-Rater. Nothing is
// connected until the user confirms; untick anyone you'd rather not add.
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Puck3D } from "@/components/puck3d";
import { Body, Card, ChunkyButton, Title } from "@/components/ui";
import { api, type CalendarPerson } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { border, color, font, radius, space } from "@/theme";

function seenLine(p: CalendarPerson): string {
  const parts = [];
  if (p.meetings) parts.push(`${p.meetings} meeting${p.meetings > 1 ? "s" : ""} lately`);
  if (p.upcoming) parts.push(`${p.upcoming} coming up`);
  if (p.emails) parts.push(`emailed ${p.emails}×`);
  return parts.join(" · ") || "On your calendar";
}

export default function People() {
  const [people, setPeople] = useState<CalendarPerson[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .calendarSuggestions()
      .then((r) => {
        if (r.people.length === 0) {
          router.replace("/sync");
          return;
        }
        setPeople(r.people);
        setPicked(new Set(r.people.map((p) => p.userId)));
      })
      .catch(() => router.replace("/sync")); // never block signup on the calendar
  }, []);

  function toggle(id: string) {
    haptic.select();
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function addThem() {
    if (!people) return;
    setSaving(true);
    try {
      const chosen = people.filter((p) => picked.has(p.userId)).map(({ userId, token }) => ({ userId, token }));
      if (chosen.length) await api.calendarAccept(chosen);
      haptic.success();
    } catch {
      // Not fatal: they can still bump these people later.
    } finally {
      setSaving(false);
      router.replace("/sync");
    }
  }

  if (!people) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: color.paper, alignItems: "center", justifyContent: "center", gap: space(5), padding: space(6) }}>
        <Puck3D mood="thinking" size={150} />
        <Title style={{ textAlign: "center", fontSize: 28 }}>Checking who you’ve met…</Title>
        <Body muted style={{ textAlign: "center" }}>Matching your calendar (and inbox, if connected) against Vibe-Rater. Nothing is saved unless you say so.</Body>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.paper }}>
      <ScrollView contentContainerStyle={{ padding: space(6), gap: space(5), paddingBottom: space(32) }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space(4) }}>
          <Puck3D mood="cheer" size={84} />
          <View style={{ flex: 1, gap: space(1) }}>
            <Title style={{ fontSize: 30 }}>
              {people.length} {people.length === 1 ? "person" : "people"} you’ve met
            </Title>
            <Body muted>They’re already on Vibe-Rater. Add them and their people show up for you.</Body>
          </View>
        </View>

        {people.map((p) => {
          const on = picked.has(p.userId);
          return (
            <Pressable key={p.userId} onPress={() => toggle(p.userId)}>
              <Card bg={on ? color.white : color.paperDeep}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: space(4) }}>
                  <View
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 24,
                      borderWidth: border,
                      borderColor: color.ink,
                      backgroundColor: on ? color.sunshine : color.paper,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text style={{ fontFamily: font.black, fontSize: 22, color: color.ink }}>{p.name[0] ?? "?"}</Text>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontFamily: font.black, fontSize: 20, color: color.ink }}>{p.name}</Text>
                    <Body muted style={{ fontSize: 14 }}>{seenLine(p)}</Body>
                  </View>
                  <View
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: radius.sm,
                      borderWidth: border,
                      borderColor: color.ink,
                      backgroundColor: on ? color.tomato : color.white,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {on ? <Text style={{ fontFamily: font.black, fontSize: 18, color: color.white }}>✓</Text> : null}
                  </View>
                </View>
              </Card>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: space(6), paddingBottom: space(10), backgroundColor: color.paper, borderTopWidth: 2, borderColor: color.ink, gap: space(3) }}>
        <ChunkyButton
          title={picked.size ? `Add ${picked.size} ${picked.size === 1 ? "person" : "people"}` : "Skip for now"}
          onPress={addThem}
          loading={saving}
        />
      </View>
    </SafeAreaView>
  );
}
