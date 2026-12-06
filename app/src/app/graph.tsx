// Full-screen people graph. Opened from the People tab's preview card.
// You + your friends are always shown; each friend's people stay folded in a pod until you
// tap the friend or the pod, then they fan out around that friend (tap again to fold).
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import type { SecondDegreeMatch } from "@viberater/shared";
import { Avatar } from "@/components/avatar";
import { clusterFriend, Constellation, ME_ID } from "@/components/constellation";
import { FriendDetail, Legend, MatchRow } from "@/components/people-rows";
import { Body } from "@/components/ui";
import { haptic } from "@/lib/haptics";
import { useSession } from "@/lib/session";
import { usePeople } from "@/lib/use-people";
import { useScreenFocused } from "@/lib/use-screen-focused";
import { border, color, font, radius, shadowOffset, space } from "@/theme";

export default function Graph() {
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const { session } = useSession();
  const focused = useScreenFocused();
  const { height: screenH } = useWindowDimensions();
  const { friends, matches, requesting, decode, requestIntro } = usePeople();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(focus ? [focus] : []));
  const [selectedId, setSelectedId] = useState<string | null>(focus ?? null);
  // Start GL only after the modal's open animation: a canvas created mid-transition can
  // draw its first frame (just "you", before data) and then stop presenting.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), 280); // just past the modal's slide-in
    return () => clearTimeout(t);
  }, []);

  const peopleOf = useMemo(() => {
    const map = new Map<string, SecondDegreeMatch[]>();
    for (const m of matches ?? []) map.set(m.bridgeId, [...(map.get(m.bridgeId) ?? []), m]);
    for (const list of map.values()) list.sort((a, b) => Number(Boolean(b.warm)) - Number(Boolean(a.warm)) || b.score - a.score);
    return map;
  }, [matches]);

  const setOpen = (friendId: string, open: boolean) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (open) next.add(friendId);
      else next.delete(friendId);
      return next;
    });

  function onTapNode(id: string | null) {
    haptic.select();
    if (id === null) {
      setSelectedId(null);
      return;
    }
    const podOf = clusterFriend(id);
    if (podOf) {
      // Tapping a pod unfolds that friend's people.
      setOpen(podOf, true);
      setSelectedId(podOf);
      return;
    }
    const isFriend = friends.some((f) => f.id === id);
    if (isFriend && (peopleOf.get(id)?.length ?? 0) > 0) {
      if (!expanded.has(id)) {
        setOpen(id, true);
        setSelectedId(id);
      } else if (selectedId === id) {
        setOpen(id, false); // tap an open, selected friend again: fold them back up
      } else {
        setSelectedId(id);
      }
      return;
    }
    setSelectedId(selectedId === id ? null : id);
  }

  const allOpen = friends.length > 0 && friends.every((f) => !peopleOf.get(f.id)?.length || expanded.has(f.id));
  const selFriend = friends.find((f) => f.id === selectedId) ?? null;
  const selMatch = (matches ?? []).find((m) => m.targetId === selectedId) ?? null;
  const total = matches?.length ?? 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.paper }}>
      {/* top bar */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(5), paddingVertical: space(2) }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close map"
          onPress={() => {
            haptic.tap();
            router.back();
          }}
          style={{ width: 44, height: 44, borderRadius: 22, borderWidth: border, borderColor: color.ink, backgroundColor: color.white, alignItems: "center", justifyContent: "center" }}
        >
          <Svg width={18} height={18} viewBox="0 0 18 18">
            <Path d="M3 3 L15 15 M15 3 L3 15" stroke={color.ink} strokeWidth={2.6} strokeLinecap="round" />
          </Svg>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: font.black, fontSize: 24, color: color.ink, letterSpacing: -0.4 }}>Your map</Text>
          <Text style={{ fontFamily: font.mono, fontSize: 12, color: color.greyDeep }}>
            {friends.length} friends · {total} people through them
          </Text>
        </View>
        <Pressable
          onPress={() => {
            haptic.select();
            setExpanded(allOpen ? new Set() : new Set(friends.filter((f) => peopleOf.get(f.id)?.length).map((f) => f.id)));
          }}
          style={{ paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: radius.pill, borderWidth: border, borderColor: color.ink, backgroundColor: allOpen ? color.ink : color.sunshine }}
        >
          <Text style={{ fontFamily: font.black, fontSize: 13, color: allOpen ? color.paper : color.ink }}>{allOpen ? "Fold all" : "Open all"}</Text>
        </Pressable>
      </View>

      {/* the graph */}
      <View style={{ flex: 1 }}>
        {focused && settled && matches !== null ? (
          <Constellation
            friends={friends}
            matches={matches ?? []}
            mode="full"
            expanded={expanded}
            selectedId={selectedId}
            focusId={selectedId}
            onTapNode={onTapNode}
          />
        ) : null}
      </View>

      <View style={{ flexDirection: "row", justifyContent: "center", gap: space(4), paddingTop: space(1) }}>
        <Legend dot={color.tomato} label="You" />
        <Legend dot={color.sunshine} label="Friends" />
        <Legend dot={color.paperDeep} label="Folded" />
        <Legend dot={color.grey} label="Their people" />
      </View>
      <Text style={{ fontFamily: font.mono, fontSize: 11, color: color.greyDeep, textAlign: "center", paddingVertical: space(2) }}>
        tap a friend to unfold · tap again to fold · pinch to zoom
      </Text>

      {/* selection sheet (a sibling below the canvas, never on top of it) */}
      {selectedId ? (
        <Animated.View
          key={selectedId}
          entering={FadeInDown.springify().damping(15)}
          style={{ marginHorizontal: space(4), marginBottom: space(3), paddingRight: shadowOffset, paddingBottom: shadowOffset, maxHeight: screenH * 0.42 }}
        >
          <View style={{ position: "absolute", left: shadowOffset, top: shadowOffset, right: 0, bottom: 0, borderRadius: radius.lg, backgroundColor: color.ink }} />
          <ScrollView
            style={{ borderRadius: radius.lg, borderWidth: border, borderColor: color.ink, backgroundColor: color.white }}
            contentContainerStyle={{ padding: space(4) }}
          >
            {selectedId === ME_ID ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
                <Avatar uri={session?.avatarUrl} name={session?.name} size={48} ring={color.tomato} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: font.black, fontSize: 18, color: color.ink }}>That’s you, in the middle.</Text>
                  <Body muted style={{ fontSize: 14 }}>{friends.length} people one bump away, {total} more through them.</Body>
                </View>
              </View>
            ) : selFriend ? (
              <FriendDetail
                friend={selFriend}
                shared={decode(selFriend)}
                people={peopleOf.get(selFriend.id)}
                onPickPerson={(m) => {
                  setOpen(m.bridgeId, true);
                  setSelectedId(m.targetId);
                }}
              />
            ) : selMatch ? (
              <MatchRow match={selMatch} loading={requesting === selMatch.targetId} onRequest={() => requestIntro(selMatch)} />
            ) : null}
          </ScrollView>
        </Animated.View>
      ) : null}
    </SafeAreaView>
  );
}
