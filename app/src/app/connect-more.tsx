// /connect-more — extra vibe sources beyond Spotify/YouTube: Strava (Composio OAuth),
// Hevy (Pro API key), Letterboxd + Duolingo (public username), steps
// (on-device) and "your field" (a tap; LinkedIn's API has no work info for normal apps). Results are saved with
// saveExtraSource() for "Sync my vibe" to merge (see lib/extra-sources.ts).
import * as Linking from "expo-linking";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState, type ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { interestLabel, isInterestSlug } from "@viberater/shared";
import { haptic } from "@/lib/haptics";
import { Puck } from "@/components/puck";
import { Body, Card, Chip, ChunkyButton, Field, Mono, Title } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { getExtraSources, removeExtraSource, saveExtraSource } from "@/lib/extra-sources";
import { FIELDS, integrations, mapFields, readSteps, type ExtraSource, type ExtraSourceResult } from "@/lib/integrations-api";
import { color, font, space } from "@/theme";

type Row = { state: "idle" } | { state: "busy"; note: string } | { state: "error"; note: string };

const COPY: Record<ExtraSource, { label: string; blurb: string; empty: string }> = {
  strava: {
    label: "Strava",
    blurb: "Your last 90 days of sweat plus your clubs. Routes and maps never leave Strava.",
    empty: "No activities lately. Rest day era, respected.",
  },
  hevy: {
    label: "Hevy",
    blurb: "Your lifts. Hevy only shows workouts to logged-in followers, so this needs a Pro API key: Settings → Developer. We use it once and forget it.",
    empty: "No workouts logged. The gym misses you.",
  },
  letterboxd: {
    label: "Letterboxd",
    blurb: "Your public diary. Films you loved become ‘you both love X’ moments.",
    empty: "Diary’s empty. Go watch something weird.",
  },
  duolingo: {
    label: "Duolingo",
    blurb: "Languages you’re learning, from your public profile. The owl is watching.",
    empty: "No courses with real XP yet.",
  },
  field: {
    label: "Your field",
    blurb: "LinkedIn won’t tell apps your job, so tap it instead. Pick up to two.",
    empty: "Field saved.",
  },
  steps: {
    label: "Steps",
    blurb: "Stompers-style: your daily average from this phone’s motion chip. Never leaves the phone except as a tier.",
    empty: "Under 7k a day. Couch era. Respect.",
  },
};

const ERRORS: Record<string, string> = {
  hevy_bad_key: "Hevy didn’t like that key. It’s Pro-only, under Settings → Developer.",
  letterboxd_not_found: "No Letterboxd by that name. Check the spelling?",
  duolingo_not_found: "Duolingo doesn’t know that username.",
  bad_username: "That username has characters we can’t look up.",
  steps_denied: "Motion access is off. Settings → Expo Go → Motion & Fitness.",
  steps_unavailable: "This phone isn’t counting steps for us.",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function errorNote(source: ExtraSource, err: unknown): string {
  const code = err instanceof ApiError ? err.code : "";
  if (code === "not_connected") return `${COPY[source].label} didn’t finish the handshake. Tap to try again.`;
  return ERRORS[code] ?? `${COPY[source].label} ghosted us. Tap to try again.`;
}


/** OAuth in the system browser -> wait for Composio to flip to connected -> fetch. */
async function pullStrava(onNote: (n: string) => void): Promise<ExtraSourceResult> {
  onNote("Opening the door…");
  const returnUrl = Linking.createURL("connect-more");
  const link = await integrations.connect("strava", returnUrl);
  if (link.redirectUrl && !link.alreadyConnected) {
    await WebBrowser.openAuthSessionAsync(link.redirectUrl, returnUrl);
    onNote("Checking the handshake…");
    let connected = false;
    for (let i = 0; i < 8 && !connected; i++) {
      connected = (await integrations.status()).sources.strava.connected;
      if (!connected) await sleep(1500);
    }
    if (!connected) throw new ApiError(409, "not_connected");
  }
  onNote("Counting your kudos…");
  return integrations.fetch("strava");
}

export default function ConnectMore() {
  const [results, setResults] = useState<Partial<Record<ExtraSource, ExtraSourceResult>>>({});
  const [rows, setRows] = useState<Partial<Record<ExtraSource, Row>>>({});
  const [hevyKey, setHevyKey] = useState("");
  const [letterboxd, setLetterboxd] = useState("");
  const [duolingo, setDuolingo] = useState("");
  const [avgSteps, setAvgSteps] = useState<number | null>(null);
  const [fields, setFields] = useState<string[]>([]);

  useEffect(() => {
    getExtraSources()
      .then((list) => {
        setResults(Object.fromEntries(list.map((r) => [r.source, r])));
        const saved = list.find((r) => r.source === "field");
        if (saved) setFields(saved.items.map((i) => i.key.replace(/^field:/, "")));
      })
      .catch(() => {});
  }, []);

  const connectedCount = Object.keys(results).length;

  async function run(source: ExtraSource, work: (onNote: (n: string) => void) => Promise<ExtraSourceResult>) {
    const setRow = (row: Row) => setRows((r) => ({ ...r, [source]: row }));
    try {
      setRow({ state: "busy", note: "Peeking…" });
      const res = await work((note) => setRow({ state: "busy", note }));
      await saveExtraSource(res);
      setResults((r) => ({ ...r, [source]: res }));
      setRow({ state: "idle" });
      haptic.success();
    } catch (err) {
      setRow({ state: "error", note: errorNote(source, err) });
      haptic.error();
    }
  }

  async function toggleField(id: string) {
    const next = fields.includes(id) ? fields.filter((f) => f !== id) : [...fields, id].slice(-2);
    setFields(next);
    if (next.length === 0) return forget("field");
    const res = mapFields(next);
    await saveExtraSource(res);
    setResults((r) => ({ ...r, field: res }));
  }

  async function forget(source: ExtraSource) {
    if (source === "field") setFields([]);
    await removeExtraSource(source);
    setResults((r) => {
      const copy = { ...r };
      delete copy[source];
      return copy;
    });
  }

  const busy = (s: ExtraSource) => rows[s]?.state === "busy";
  const buttonTitle = (s: ExtraSource, idle: string) => {
    const row = rows[s];
    return row?.state === "busy" ? row.note : idle;
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.paper }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: space(6), gap: space(6), paddingBottom: space(40) }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", alignItems: "center", gap: space(4) }}>
          <Puck mood={connectedCount > 0 ? "cheer" : "idle"} size={72} />
          <View style={{ flex: 1 }}>
            <Title style={{ fontSize: 30 }}>More of you</Title>
            <Body muted>Every app you plug in is another way to hear “someone here shares your vibe.”</Body>
          </View>
        </View>

        <SourceCard source="strava" result={results.strava} row={rows.strava} onForget={() => forget("strava")}>
          <ChunkyButton
            title={buttonTitle("strava", results.strava ? "Refresh Strava" : "Connect Strava")}
            variant="tomato"
            disabled={busy("strava")}
            onPress={() => run("strava", pullStrava)}
          />
        </SourceCard>

        <Card bg={fields.length ? color.white : color.paperDeep}>
          <View style={{ gap: space(3) }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ fontFamily: font.black, fontSize: 20, color: color.ink }}>
                {fields.length ? <Text style={{ color: color.mint }}>✓ </Text> : null}
                {COPY.field.label}
              </Text>
              <Mono style={{ color: color.greyDeep, fontSize: 12 }}>{fields.length}/2</Mono>
            </View>
            <Body muted style={{ fontSize: 14 }}>{COPY.field.blurb}</Body>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
              {FIELDS.map((f) => (
                <Chip key={f.id} label={f.label} active={fields.includes(f.id)} weight={3} onPress={() => void toggleField(f.id)} />
              ))}
            </View>
          </View>
        </Card>

        <SourceCard source="letterboxd" result={results.letterboxd} row={rows.letterboxd} onForget={() => forget("letterboxd")}>
          <Field label="Letterboxd username" placeholder="yourname" value={letterboxd} onChangeText={setLetterboxd} autoCapitalize="none" autoCorrect={false} />
          <ChunkyButton
            title={buttonTitle("letterboxd", letterboxd.trim() ? "Pull my diary" : "Try sample taste")}
            variant="ink"
            small
            disabled={busy("letterboxd")}
            onPress={() => run("letterboxd", () => integrations.fetch("letterboxd", { username: letterboxd.trim() || undefined }))}
          />
        </SourceCard>

        <SourceCard source="hevy" result={results.hevy} row={rows.hevy} onForget={() => forget("hevy")}>
          <Field
            label="Hevy API key"
            placeholder="xxxxxxxx-xxxx-…"
            value={hevyKey}
            onChangeText={setHevyKey}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
          />
          <ChunkyButton
            title={buttonTitle("hevy", hevyKey.trim() ? "Pull my lifts" : "Try sample lifts")}
            variant="ink"
            small
            disabled={busy("hevy")}
            onPress={() =>
              run("hevy", async () => {
                const res = await integrations.fetch("hevy", { apiKey: hevyKey.trim() || undefined });
                setHevyKey(""); // used once, gone
                return res;
              })
            }
          />
        </SourceCard>

        <SourceCard source="duolingo" result={results.duolingo} row={rows.duolingo} onForget={() => forget("duolingo")}>
          <Field label="Duolingo username" placeholder="yourname" value={duolingo} onChangeText={setDuolingo} autoCapitalize="none" autoCorrect={false} />
          <ChunkyButton
            title={buttonTitle("duolingo", duolingo.trim() ? "Pull my languages" : "Try sample languages")}
            variant="sunshine"
            small
            disabled={busy("duolingo")}
            onPress={() => run("duolingo", () => integrations.fetch("duolingo", { username: duolingo.trim() || undefined }))}
          />
        </SourceCard>

        <SourceCard
          source="steps"
          result={results.steps}
          row={rows.steps}
          onForget={() => forget("steps")}
          extra={avgSteps !== null ? `${avgSteps.toLocaleString()} steps a day this week` : undefined}
        >
          <ChunkyButton
            title={buttonTitle("steps", "Count my steps")}
            variant="sunshine"
            small
            disabled={busy("steps")}
            onPress={() =>
              run("steps", async () => {
                const res = await readSteps();
                setAvgSteps(res.avgSteps);
                return { source: res.source, placeholder: res.placeholder, picks: res.picks, items: res.items };
              })
            }
          />
        </SourceCard>

        <Card bg={color.paperDeep}>
          <View style={{ gap: space(2) }}>
            <Text style={{ fontFamily: font.black, fontSize: 18, color: color.ink }}>Not yet, and why</Text>
            <Body muted style={{ fontSize: 14 }}>
              Beli, Untappd, AllTrails: no door for apps like us. Beli and friends still count through Gmail vibe receipts on the sync screen.
            </Body>
            <Body muted style={{ fontSize: 14 }}>
              LinkedIn only hands apps your name and photo, hence the field picker. Goodreads shut its feeds.
            </Body>
          </View>
        </Card>
      </ScrollView>

      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: space(6), paddingBottom: space(10), backgroundColor: color.paper, borderTopWidth: 2, borderColor: color.ink }}>
        <ChunkyButton
          title={connectedCount ? `Done · ${connectedCount} plugged in` : "Maybe later"}
          variant={connectedCount ? "tomato" : "paper"}
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/sync"))}
        />
      </View>
    </SafeAreaView>
  );
}

function SourceCard({
  source,
  result,
  row,
  onForget,
  extra,
  children,
}: {
  source: ExtraSource;
  result?: ExtraSourceResult;
  row?: Row;
  onForget: () => void;
  extra?: string;
  children: ReactNode;
}) {
  const copy = COPY[source];
  const names = result?.items.map((i) => i.name) ?? [];
  return (
    <Card bg={result ? color.white : color.paperDeep}>
      <View style={{ gap: space(3) }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ fontFamily: font.black, fontSize: 20, color: color.ink }}>
            {result ? <Text style={{ color: color.mint }}>✓ </Text> : null}
            {copy.label}
          </Text>
          {result ? (
            <Text onPress={() => { haptic.select(); onForget(); }} style={{ fontFamily: font.bold, fontSize: 14, color: color.greyDeep }}>
              Forget
            </Text>
          ) : null}
        </View>
        {result ? (
          <View style={{ gap: space(2) }}>
            {result.picks.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space(2) }}>
                {result.picks.map((p) => (
                  <Chip key={p.slug} label={isInterestSlug(p.slug) ? interestLabel(p.slug) : p.slug} active weight={p.weight} />
                ))}
              </View>
            ) : (
              <Body muted style={{ fontSize: 14 }}>{copy.empty}</Body>
            )}
            {names.length ? (
              <Body style={{ fontSize: 14 }}>
                {names.slice(0, 3).join(", ")}
                {names.length > 3 ? ` +${names.length - 3} more` : ""}
              </Body>
            ) : null}
            {extra ? <Mono style={{ color: color.greyDeep, fontSize: 12 }}>{extra}</Mono> : null}
            {result.placeholder ? <Mono style={{ color: color.greyDeep, fontSize: 12 }}>demo mode · sample taste</Mono> : null}
          </View>
        ) : (
          <Body muted style={{ fontSize: 14 }}>{copy.blurb}</Body>
        )}
        {children}
        {row?.state === "error" ? <Text style={{ fontFamily: font.bold, color: color.tomatoDeep, fontSize: 14 }}>{row.note}</Text> : null}
      </View>
    </Card>
  );
}
