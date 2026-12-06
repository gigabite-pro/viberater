import * as Linking from "expo-linking";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  INTERESTS,
  artistKey,
  interestLabel,
  isInterestSlug,
  clientHash,
  entityId,
  mergePicks,
  type InterestCategory,
  type InterestPick,
  type SyncedArtist,
  type SyncedTrack,
  type SyncedChannel,
  type SyncFetchDetail,
  type SyncProvider,
} from "@viberater/shared";
import { haptic } from "@/lib/haptics";
import { Puck } from "@/components/puck";
import { Puck3D } from "@/components/puck3d";
import { Body, Card, Chip, ChunkyButton, Field, Mono, Title } from "@/components/ui";
import { api, ApiError, type ReceiptSource } from "@/lib/api";
import { consentCopy, runConsent } from "@/lib/consent";
import { SIMULATED_SOURCES } from "@/lib/demo-sources";
import { getExtraSources } from "@/lib/extra-sources";
import { loadFeed, saveFeed } from "@/lib/feed-cache";
import type { ExtraSourceResult } from "@/lib/integrations-api";
import { extractInterests } from "@/lib/inference";
import { updateSession } from "@/lib/session";
import { color, font, space } from "@/theme";

const SECTIONS: { category: InterestCategory; title: string }[] = [
  { category: "music", title: "On repeat" },
  { category: "content", title: "Watching & reading" },
  { category: "irl", title: "Out in the world" },
];

const MIN_PICKS = 5;
type Weight = InterestPick["weight"];
const NEXT: Record<number, Weight | 0> = { 0: 2, 2: 3, 3: 1, 1: 0 };

type Source =
  | { state: "idle" }
  | { state: "busy"; note: string }
  | { state: "error"; note: string; reconnect?: boolean }
  | { state: "done"; placeholder: boolean; names: string[]; songs?: string[]; note?: string; upgrade?: boolean };

interface Synced {
  artists: SyncedArtist[];
  tracks: SyncedTrack[];
  channels: SyncedChannel[];
}

const SOURCE_COPY: Record<SyncProvider, { label: string; noun: string; empty: string }> = {
  spotify: { label: "Spotify", noun: "artists", empty: "No top artists yet. Play more music, honestly." },
  youtube: { label: "YouTube", noun: "channels", empty: "Zero subscriptions. A mysterious lurker." },
};


/** A consent that didn't land, with copy ready for the row. */
class ConsentError extends Error {}

type Pulled = {
  placeholder: boolean;
  artists?: SyncedArtist[];
  tracks?: SyncedTrack[];
  channels?: SyncedChannel[];
  detail?: SyncFetchDetail;
  fromCache?: boolean;
};

/** Connect (OAuth in the system browser) -> wait for Composio to flip to active -> fetch. */
async function pullProvider(provider: SyncProvider, onNote: (note: string) => void, reconnect = false): Promise<Pulled> {
  const label = SOURCE_COPY[provider].label;
  onNote("Opening the door…");
  const returnUrl = Linking.createURL("sync");
  const link = await api.syncConnect(provider, returnUrl, reconnect);
  if (link.redirectUrl && !link.alreadyConnected) {
    onNote(`Waiting for ${label}…`);
    const out = await runConsent(link.redirectUrl, returnUrl, async () => {
      const s = await api.syncStatus();
      return s.detail?.[provider] ?? { state: s.connected[provider] ? "active" : "pending" };
    });
    if (!out.ok) throw new ConsentError(consentCopy(label, out.why));
  }
  onNote(`Grabbing your ${SOURCE_COPY[provider].noun}…`);
  try {
    const res = await api.syncFetch(provider);
    const out: Pulled =
      res.provider === "spotify"
        ? { placeholder: res.placeholder, artists: res.artists, tracks: res.tracks ?? [], detail: res.detail }
        : { placeholder: res.placeholder, channels: res.channels, detail: res.detail };
    if (!res.placeholder) void saveFeed(provider, (out.artists ?? out.channels ?? []) as SyncedArtist[]);
    return out;
  } catch (e) {
    // Shared quota or a hiccup (not a "you need to do something" error): use this account's
    // last good fetch on this phone, if there is one.
    const code = e instanceof ApiError ? e.code : "network";
    const transient = /_quota$|^composio_|^network$|^timeout$|^server_error$/.test(code);
    const cached = transient ? await loadFeed(provider) : [];
    if (cached.length) {
      return provider === "spotify"
        ? { placeholder: false, artists: cached, fromCache: true }
        : { placeholder: false, channels: cached, fromCache: true };
    }
    throw e;
  }
}

/** What went wrong, in words, and whether the fix is a fresh consent. */
function errorFor(provider: SyncProvider, e: unknown): { note: string; reconnect?: boolean } {
  const label = SOURCE_COPY[provider].label;
  if (e instanceof ConsentError) return { note: e.message };
  const code = e instanceof ApiError ? e.code : "network";
  if (code === "spotify_not_allowlisted") {
    return {
      note: "Spotify needs one more step: this app is still invite-only on Spotify’s side. Ask the host to add your Spotify email, then tap again.",
    };
  }
  if (code.endsWith("_quota")) return { note: `${label}’s daily limit is maxed out (it’s shared). Try after 3am, or tap chips below.` };
  if (code.endsWith("_reauth")) return { note: `${label} needs a fresh sign-in.`, reconnect: true };
  if (code.endsWith("_scope")) return { note: `${label} needs one more permission.`, reconnect: true };
  if (code === "youtube_no_channel") {
    return { note: "This Google account has no YouTube channel, so there are no subscriptions to read. Tap chips below instead." };
  }
  if (code === "not_connected") return { note: `${label} isn’t connected yet. Tap to try again.` };
  if (code === "network" || code === "timeout") return { note: "Can’t reach the Vibe-Rater server. Tap to try again." };
  return { note: `${label} ghosted us. Tap to try again.` };
}

/** One honest line on where the list came from. */
function sourceNote(provider: SyncProvider, res: Pulled): { note?: string; upgrade?: boolean } {
  if (res.fromCache) return { note: "From this phone’s last sync (couldn’t reach it live)" };
  const d = res.detail;
  if (!d) return {};
  if (provider === "youtube") {
    return d.fromLogs ? { note: "From your last sync: YouTube’s shared daily limit is maxed right now" } : {};
  }
  const ranges = [
    d.shortTerm ? "4-week" : null,
    d.mediumTerm ? "6-month" : null,
    d.longTerm ? "all-time" : null,
  ].filter(Boolean);
  const extras = [
    typeof d.followed === "number" && d.followed ? `${d.followed} followed` : null,
    typeof d.recentlyPlayed === "number" && d.recentlyPlayed ? `${d.recentlyPlayed} recent plays` : null,
  ].filter(Boolean);
  const note = ranges.length ? `From your ${ranges.join(", ")} tops${extras.length ? ` + ${extras.join(", ")}` : ""}` : undefined;
  return { note, upgrade: d.recentlyPlayed === "no_scope" || d.followed === "no_scope" };
}

export default function Sync() {
  const [weights, setWeights] = useState<Record<string, Weight>>({});
  const [artistsText, setArtistsText] = useState("");
  const [stage, setStage] = useState<"pick" | "thinking" | "error">("pick");
  const [needPicks, setNeedPicks] = useState(false);
  // Vibe receipts from Gmail (allowlisted senders -> interests), if Gmail is connected.
  const [receipts, setReceipts] = useState<{ sources: ReceiptSource[]; picks: InterestPick[] } | null>(null);
  const [synced, setSynced] = useState<Synced>({ artists: [], tracks: [], channels: [] });
  // Strava / Hevy / Letterboxd / Duolingo / steps from /connect-more (real results only).
  const [extra, setExtra] = useState<ExtraSourceResult[]>([]);
  useFocusEffect(
    useCallback(() => {
      Promise.all([getExtraSources().catch(() => []), api.me().catch(() => null)]).then(([all, me]) => {
        const real = all.filter((x) => !x.placeholder);
        // Demo accounts (server flag) also get the simulated "other apps"; a real
        // connection of the same source wins.
        const sim = me?.simulateExtras ? SIMULATED_SOURCES.filter((s) => !real.some((r) => r.source === s.source)) : [];
        setExtra([...sim, ...real]);
      });
    }, []),
  );
  const [sources, setSources] = useState<Record<SyncProvider, Source>>({
    spotify: { state: "idle" },
    youtube: { state: "idle" },
  });

  const picked = Object.keys(weights).length;
  const syncedCount = synced.artists.length + synced.channels.length;
  // A synced feed carries the profile on its own; otherwise ask for a handful of picks.
  const ready =
    picked >= MIN_PICKS || syncedCount > 0 || Boolean(receipts?.picks.length) || extra.some((x) => x.picks.length > 0);
  const artists = useMemo(
    () =>
      [...new Map(artistsText.split(/[,\n]/).map((s) => s.trim()).filter(Boolean).map((n) => [artistKey(n), n])).values()].slice(0, 30),
    [artistsText],
  );

  function cycle(slug: string) {
    setWeights((w) => {
      const next = NEXT[w[slug] ?? 0];
      const copy = { ...w };
      if (next === 0) delete copy[slug];
      else copy[slug] = next;
      return copy;
    });
  }

  async function connect(provider: SyncProvider, reconnect = false) {
    const setSource = (src: Source) => setSources((s) => ({ ...s, [provider]: src }));
    try {
      const res = await pullProvider(provider, (note) => setSource({ state: "busy", note }), reconnect);
      if (res.artists) setSynced((s) => ({ ...s, artists: res.artists ?? [], tracks: res.tracks ?? [] }));
      if (res.channels) setSynced((s) => ({ ...s, channels: res.channels ?? [] }));
      const names = (res.artists ?? res.channels ?? []).map((x) => x.name);
      const songs = res.tracks?.map((t) => (t.artists[0] ? `${t.name} (${t.artists[0]})` : t.name));
      setSource({ state: "done", placeholder: res.placeholder, names, songs, ...sourceNote(provider, res) });
      haptic.success();
    } catch (e) {
      const err = errorFor(provider, e);
      setSource({ state: "error", ...err });
      if (e instanceof ConsentError || (e instanceof ApiError && e.status !== 502)) haptic.warning();
      else haptic.error();
    }
  }

  // Gmail (optional): vibe receipts load on open if connected; otherwise a row offers it.
  const [gmail, setGmail] = useState<"unknown" | "off" | "busy" | "on" | "na">("unknown");
  // Don't let a sync start while a feed (e.g. the YouTube auto-pull) is still loading,
  // or the profile would be saved without it.
  const pulling = Object.values(sources).some((x) => x.state === "busy") || gmail === "busy";

  function applyReceipts(r: Awaited<ReturnType<typeof api.gmailReceipts>>) {
    if (r.placeholder) return setGmail("na");
    setGmail(r.connected ? "on" : "off");
    if (r.connected && r.sources.length) setReceipts({ sources: r.sources, picks: r.picks });
  }
  async function loadReceipts() {
    applyReceipts(await api.gmailReceipts());
  }
  async function connectGmail() {
    setGmail("busy");
    try {
      const returnUrl = Linking.createURL("sync");
      const link = await api.googleLink(returnUrl, "gmail");
      if (link.redirectUrl && !link.alreadyConnected) {
        await runConsent(link.redirectUrl, returnUrl, async () => (await api.googleStatus()).detail?.gmail);
      }
      await loadReceipts();
      haptic.success();
    } catch {
      setGmail("off");
      haptic.warning();
    }
  }
  useEffect(() => {
    api
      .gmailReceipts()
      .then(applyReceipts)
      .catch(() => setGmail("na"));
  }, []);

  // YouTube is asked for during Google sign-in. If it's already connected (real mode),
  // pull the subscriptions straight away instead of making the user tap.

  useEffect(() => {
    let cancelled = false;
    api
      .syncStatus()
      .then((s) => {
        if (!cancelled && !s.placeholder && s.connected.youtube) void connect("youtube");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function sync() {
    setStage("thinking");
    try {
      const manual: InterestPick[] = Object.entries(weights).map(([slug, weight]) => ({ slug, weight }));
      // Artists are keyed by normalized name (artistKey), not Spotify id, so synced, typed
      // and seeded artists collide into one hash. Post-hackathon: real ids + a name alias.
      // Main artists of top songs count as artists too (deduped against top artists).
      const topKeys = new Set(synced.artists.map((a) => artistKey(a.name)));
      const songArtists = [...new Map(
        synced.tracks.flatMap((t) => t.artists.slice(0, 1)).filter((n) => !topKeys.has(artistKey(n))).map((n) => [artistKey(n), n]),
      ).values()];
      const syncedKeys = new Set([...topKeys, ...songArtists.map(artistKey)]);
      const typed = artists.filter((n) => !syncedKeys.has(artistKey(n)));
      // Everything maps to interests through the model (genre lookup first, cloud for the tail)...
      const modelPicks = await extractInterests({
        artists: [
          ...synced.artists.map(({ name, genres }) => ({ name, genres })),
          ...songArtists.map((name) => ({ name })),
          ...typed.map((name) => ({ name })),
        ].slice(0, 50),
        channels: synced.channels.slice(0, 50).map(({ name }) => ({ name })), // route max 50
      });
      // ...and hashed HERE before upload. Deduped by key so the rarity bonus never
      // double-counts; `items` stays index-aligned with the hashes so shared matches
      // decode back into names on this phone.
      const entities: { key: string; name: string }[] = [
        ...synced.artists.map((a) => ({ key: entityId.spotifyArtist(artistKey(a.name)), name: a.name })),
        ...songArtists.map((n) => ({ key: entityId.spotifyArtist(artistKey(n)), name: n })),
        ...typed.map((n) => ({ key: entityId.spotifyArtist(artistKey(n)), name: n })),
        ...extra.flatMap((x) => x.items), // already namespaced: strava:club:…, film:tmdb:…
        ...synced.channels.map((c) => ({ key: entityId.youtubeChannel(c.id), name: c.name })),
      ];
      // The server takes at most 200 hashes; the long tail of subscriptions goes first.
      const unique = entities.filter((e, i) => entities.findIndex((x) => x.key === e.key) === i).slice(0, 200);
      const entityHashes = unique.map((e) => clientHash(e.key));
      const picks = mergePicks(manual, modelPicks, receipts?.picks ?? [], ...extra.map((x) => x.picks));
      if (picks.length === 0) {
        // Channels need the model to become interests; without it, ask for a few chips.
        setNeedPicks(true);
        setStage("pick");
        haptic.warning();
        return;
      }
      await api.profile({ picks, entityHashes });
      await updateSession({ items: unique.map((e) => e.name), hasProfile: true });
      void haptic.celebrate();
      router.replace("/receipt");
    } catch {
      setStage("error");
      haptic.error();
    }
  }

  if (stage === "thinking") {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: color.paper, alignItems: "center", justifyContent: "center", gap: space(6), padding: space(6) }}>
        <Puck3D mood="thinking" size={170} />
        <Title style={{ textAlign: "center" }}>Reading your vibe…</Title>
        <Body muted style={{ textAlign: "center" }}>
          Turning your taste into 48 numbers. Artists get fingerprinted for matching; your synced list is saved to your profile.
        </Body>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.paper }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: space(6), gap: space(6), paddingBottom: space(40) }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", alignItems: "center", gap: space(4) }}>
          <Puck mood={stage === "error" ? "sad" : "idle"} size={72} />
          <View style={{ flex: 1 }}>
            <Title style={{ fontSize: 30 }}>Sync my vibe</Title>
            <Body muted>Tap once to pick. Tap again to say you’re really into it.</Body>
          </View>
        </View>

        <Card bg={color.paperDeep}>
          <View style={{ gap: space(3) }}>
            <Text style={{ fontFamily: font.black, fontSize: 20, color: color.ink }}>Plug in your feeds</Text>
            <Body muted style={{ fontSize: 14 }}>
              We read your top artists, songs and subscriptions. Names get hashed on this phone for matching, and the list is saved to your profile.
            </Body>
            {(["spotify", "youtube"] as const).map((p) => (
              <SourceRow key={p} provider={p} source={sources[p]} onPress={(reconnect) => connect(p, reconnect)} />
            ))}
            <ChunkyButton
              title={
                extra.length
                  ? `More apps: ${extra.map((x) => x.source[0].toUpperCase() + x.source.slice(1)).join(", ")} ✓`
                  : "More apps: Strava, Hevy, Letterboxd…"
              }
              variant="paper"
              small
              onPress={() => router.push("/connect-more")}
            />
            {gmail === "off" || gmail === "busy" ? (
              <ChunkyButton
                title={gmail === "busy" ? "Connecting Gmail…" : "Connect Gmail (vibe receipts)"}
                variant="paper"
                small
                loading={gmail === "busy"}
                onPress={connectGmail}
              />
            ) : null}
          </View>
        </Card>

        {receipts ? (
          <Card bg={color.sunshine}>
            <View style={{ gap: space(2) }}>
              <Text style={{ fontFamily: font.black, fontSize: 20, color: color.ink }}>Vibe receipts</Text>
              <Body style={{ fontSize: 15 }}>
                {receipts.sources.slice(0, 5).map((r) => `${r.label} ×${r.count}`).join(" · ")}
              </Body>
              <Body muted style={{ fontSize: 13, color: color.ink }}>
                Counted from inbox senders only. Nothing stored. Adds:{" "}
                {receipts.picks.map((p) => (isInterestSlug(p.slug) ? interestLabel(p.slug) : p.slug)).join(", ")}
              </Body>
            </View>
          </Card>
        ) : null}

        {SECTIONS.map((section) => (
          <View key={section.category} style={{ gap: space(3) }}>
            <Text style={{ fontFamily: font.black, fontSize: 20, color: color.ink }}>{section.title}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
              {INTERESTS.filter((i) => i.category === section.category).map((i) => (
                <Chip key={i.slug} label={i.label} active={Boolean(weights[i.slug])} weight={weights[i.slug]} onPress={() => cycle(i.slug)} />
              ))}
            </View>
          </View>
        ))}

        <Field
          label="Artists or creators you can’t stop playing"
          placeholder="Kaytranada, Tems, Fireship"
          value={artistsText}
          onChangeText={setArtistsText}
          multiline
          autoCorrect={false}
          style={{ minHeight: 90, textAlignVertical: "top" }}
        />
        {artists.length > 0 ? <Mono style={{ color: color.greyDeep }}>{artists.length} names → hashed on this phone before upload</Mono> : null}
        {stage === "error" ? (
          <Text style={{ fontFamily: font.bold, color: color.tomatoDeep, fontSize: 15 }}>
            Sync didn’t go through. Check the connection and try again.
          </Text>
        ) : null}
        {needPicks && Object.keys(weights).length === 0 ? (
          <Text style={{ fontFamily: font.bold, color: color.tomatoDeep, fontSize: 15 }}>
            Couldn’t read your vibe from those channels yet. Tap a few chips above and sync again.
          </Text>
        ) : null}
      </ScrollView>

      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: space(6), paddingBottom: space(10), backgroundColor: color.paper, borderTopWidth: 2, borderColor: color.ink }}>
        <ChunkyButton
          title={
            pulling
              ? "Pulling your feeds…"
              : ready
                ? "Sync my vibe"
                : `Pick ${MIN_PICKS - picked} more or plug in a feed`
          }
          onPress={sync}
          disabled={!ready || pulling}
          loading={pulling}
        />
      </View>
    </SafeAreaView>
  );
}

function SourceRow({ provider, source, onPress }: { provider: SyncProvider; source: Source; onPress: (reconnect: boolean) => void }) {
  const copy = SOURCE_COPY[provider];
  if (source.state === "done") {
    const shown = source.names.slice(0, 3).join(", ");
    const more = source.names.length - 3;
    return (
      <View style={{ gap: space(1), paddingVertical: space(1) }}>
        <Text style={{ fontFamily: font.bold, fontSize: 16, color: color.ink }}>
          <Text style={{ color: color.mint }}>✓ </Text>
          {copy.label} connected: {source.names.length} {copy.noun}
          {source.songs?.length ? ` · ${source.songs.length} songs` : ""}
        </Text>
        <Body muted style={{ fontSize: 14 }}>
          {source.names.length === 0 ? copy.empty : `${shown}${more > 0 ? ` +${more} more` : ""}`}
        </Body>
        {source.songs?.length ? (
          <Body muted style={{ fontSize: 14 }}>
            On repeat: {source.songs.slice(0, 2).join(", ")}
            {source.songs.length > 2 ? ` +${source.songs.length - 2}` : ""}
          </Body>
        ) : null}
        {source.note ? <Mono style={{ color: color.greyDeep, fontSize: 12 }}>{source.note}</Mono> : null}
        {source.upgrade ? (
          <Text
            accessibilityRole="button"
            onPress={() => onPress(true)}
            style={{ fontFamily: font.bold, fontSize: 13, color: color.ink, textDecorationLine: "underline" }}
          >
            Add recently played + followed artists (reconnect)
          </Text>
        ) : null}
        {source.placeholder ? <Mono style={{ color: color.greyDeep, fontSize: 12 }}>demo mode · sample Toronto taste</Mono> : null}
      </View>
    );
  }
  const reconnect = source.state === "error" && Boolean(source.reconnect);
  return (
    <View style={{ gap: space(1) }}>
      <ChunkyButton
        title={
          source.state === "busy"
            ? source.note
            : reconnect
              ? `Reconnect ${copy.label}`
              : source.state === "error"
                ? `Try ${copy.label} again`
                : `Connect ${copy.label}`
        }
        variant={provider === "spotify" ? "ink" : "sunshine"}
        disabled={source.state === "busy"}
        onPress={() => onPress(reconnect)}
      />
      {source.state === "error" ? (
        <Text style={{ fontFamily: font.bold, color: color.tomatoDeep, fontSize: 14 }}>{source.note}</Text>
      ) : null}
    </View>
  );
}
