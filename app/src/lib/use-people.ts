// Shared by the People tab and the full-screen graph: polls /api/graph while the screen is
// focused, decodes shared items on the phone, and requests intros ("Ask X to vouch").
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { interestLabel, isInterestSlug, type SecondDegreeMatch } from "@viberater/shared";
import { api, type Friend } from "@/lib/api";
import { SIMULATED_ITEM_NAMES } from "@/lib/demo-sources";
import { haptic } from "@/lib/haptics";
import { writeOpener } from "@/lib/inference";
import { useSession } from "@/lib/session";

const POLL_MS = 3000;
/** No intro waiting on a bridge's YES: poll every other tick (6s). A pending intro keeps the
 *  live unblur at 3s; focusing the screen always loads right away. */
const IDLE_EVERY = 2;

export const isRevealed = (m: SecondDegreeMatch) => m.introState === "INTRO_SENT" || m.introState === "APPROVED";

/** Last good /api/graph result, shared by every screen: the map opens instantly with it
 *  and refreshes in the background instead of waiting on a network round trip. */
let cache: { friends: Friend[]; matches: SecondDegreeMatch[] } | null = null;

export interface Shared {
  items: string[];
  interests: string[];
}

export function usePeople({ onUnblur }: { onUnblur?: (m: SecondDegreeMatch) => void } = {}) {
  const { session } = useSession();
  const [friends, setFriends] = useState<Friend[]>(() => cache?.friends ?? []);
  const [matches, setMatches] = useState<SecondDegreeMatch[] | null>(() => cache?.matches ?? null);
  const [requesting, setRequesting] = useState<string | null>(null);
  // Demo accounts (server-built profile): the server sends the item names in upload order.
  const [demoNames, setDemoNames] = useState<string[] | null>(null);
  const prevStates = useRef(new Map<string, string | null>((cache?.matches ?? []).map((m) => [m.targetId, m.introState])));
  const unblurCb = useRef(onUnblur);
  const ticks = useRef(0);
  useEffect(() => {
    unblurCb.current = onUnblur;
  }, [onUnblur]);

  useEffect(() => {
    api
      .me()
      .then((m) => setDemoNames(m.simulateExtras && m.demoItemNames?.length ? m.demoItemNames : null))
      .catch(() => {});
  }, []);
  // Names for my own uploaded items (index-aligned). A demo profile built server-side
  // (scripts/demo-me.ts) has no list on this phone yet: fall back to the simulated order.
  const myItems = demoNames ?? (session?.items.length ? session.items : SIMULATED_ITEM_NAMES);

  const load = useCallback(async () => {
    try {
      const g = await api.graph();
      // Detect the live unblur: PENDING_BRIDGE -> INTRO_SENT since the last poll.
      for (const m of g.matches) {
        const before = prevStates.current.get(m.targetId);
        if (before === "PENDING_BRIDGE" && isRevealed(m)) unblurCb.current?.(m);
        prevStates.current.set(m.targetId, m.introState);
      }
      cache = { friends: g.friends, matches: g.matches };
      setFriends(g.friends);
      setMatches(g.matches);
    } catch {
      // keep the last good state; next poll retries
    }
  }, []);

  // Load once on mount as well: a screen opened as a modal can get its focus event late.
  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const t = setInterval(() => {
        const waiting = (cache?.matches ?? []).some((m) => m.introState === "PENDING_BRIDGE");
        if (waiting || ++ticks.current % IDLE_EVERY === 0) void load();
      }, POLL_MS);
      return () => clearInterval(t);
    }, [load]),
  );

  const decode = useCallback(
    (m: { sharedIdx?: number[]; sharedInterests?: string[] }): Shared => ({
      items: (m.sharedIdx ?? []).map((i) => myItems[i]).filter((x): x is string => Boolean(x)),
      interests: (m.sharedInterests ?? []).filter(isInterestSlug).map(interestLabel),
    }),
    [myItems],
  );

  async function requestIntro(m: SecondDegreeMatch) {
    setRequesting(m.targetId);
    try {
      const d = decode(m);
      const opener = await writeOpener({
        requesterName: session?.name.split(" ")[0] ?? "",
        bridgeName: m.bridgeName,
        shared: [...d.items, ...d.interests].slice(0, 4),
      });
      await api.intro({ targetId: m.targetId, opener });
      prevStates.current.set(m.targetId, "PENDING_BRIDGE");
      haptic.success();
      await load();
    } catch {
      haptic.error();
    } finally {
      setRequesting(null);
    }
  }

  return { friends, matches, requesting, load, decode, requestIntro };
}
