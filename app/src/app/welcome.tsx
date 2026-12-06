// Signup: "Continue with Google" (via Composio) first, then the phone number intros
// are texted to. "No Google?" keeps the plain name + phone path as a fallback.
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { Avatar } from "@/components/avatar";
import { Puck3D } from "@/components/puck3d";
import { offerLong } from "@viberater/shared";
import { Body, Card, ChunkyButton, Field, OfferBadge, Title } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { choosePhoto, uploadPhoto, type PickedPhoto } from "@/lib/avatar";
import { consentCopy, runConsent } from "@/lib/consent";
import { haptic } from "@/lib/haptics";
import { getSession, saveSession, updateSession } from "@/lib/session";
import { border, color, font, radius, shadowOffset, space } from "@/theme";

type Stage = "start" | "details";
type Via = "google" | "phone";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function errorCopy(e: unknown): string {
  const code = e instanceof ApiError ? e.code : "network";
  if (code === "bad_phone") return "That number looks off. Try 10 digits.";
  if (code === "phone_taken") return "That number’s already on Vibe-Rater. Sign in with the Google account you used.";
  if (code === "network" || code === "timeout") return "Can’t reach the Vibe-Rater server. Same network as the Mac?";
  if (code === "google_not_connected") return "Google didn’t finish connecting. Give it another go?";
  if (code.startsWith("consent:")) return code.slice("consent:".length);
  if (code === "google_reauth") return "Google needs a fresh sign-in. Tap Continue with Google again.";
  return "Something broke on our end. Try again?";
}

export default function Welcome() {
  const { creator } = useLocalSearchParams<{ creator?: string }>();
  const [stage, setStage] = useState<Stage>("start");
  // "maya" -> "Maya" for the offer line ("Join Maya's community on Vibe-Rater…").
  const creatorFirst = creator ? creator.replace(/^@/, "").charAt(0).toUpperCase() + creator.replace(/^@/, "").slice(1) : null;
  // Fan (meet people) or creator (run a community). Picked first; switchable later on Me.
  const [role, setRole] = useState<"fan" | "creator" | null>(null);
  const [via, setVia] = useState<Via>("google");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [ig, setIg] = useState("");
  const [discoverable, setDiscoverable] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gmail, setGmail] = useState<"idle" | "busy" | "done" | "skipped">("idle");
  // Picked now, uploaded once the account exists (the phone path has no account yet).
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);

  async function pickPhoto() {
    haptic.select();
    const p = await choosePhoto({ canRemove: Boolean(photo) });
    if (p === "remove") setPhoto(null);
    else if (p) {
      setPhoto(p);
      haptic.success();
    }
  }

  // Optional: people you email + "vibe receipts". Metadata only (no bodies), nothing stored.
  async function connectGmail() {
    setGmail("busy");
    try {
      const returnUrl = Linking.createURL("welcome");
      const link = await api.googleLink(returnUrl, "gmail");
      if (link.redirectUrl && !link.alreadyConnected) {
        const out = await runConsent(link.redirectUrl, returnUrl, async () => (await api.googleStatus()).detail?.gmail);
        setGmail(out.ok ? "done" : "skipped");
        if (out.ok) haptic.success();
        return;
      }
      setGmail(link.alreadyConnected ? "done" : "skipped");
    } catch {
      setGmail("skipped");
    }
  }

  const canSubmit = name.trim().length > 0 && phone.replace(/\D/g, "").length >= 10;

  async function continueWithGoogle() {
    setLoading(true);
    setError(null);
    try {
      // 1. A provisional account gives the Google connection a stable user id.
      if (!getSession()) {
        const res = await api.authStart();
        await saveSession({ secret: res.secret, userId: res.userId, username: res.username, name: "", items: [], hasProfile: false, onboarded: false });
      }
      // 2. Composio-hosted Google consent in the system browser.
      const returnUrl = Linking.createURL("welcome");
      const link = await api.googleLink(returnUrl);
      if (link.placeholder) {
        // No Composio key on the server: carry on with the manual details form.
        setVia("phone");
        setStage("details");
        return;
      }
      if (link.redirectUrl) {
        const out = await runConsent(link.redirectUrl, returnUrl, async () => (await api.googleStatus()).detail?.calendar);
        if (!out.ok) throw new ApiError(0, `consent:${consentCopy("Google", out.why)}`);
      }

      // 3. Identity from Google (the connection is active; retry a beat if Composio lags).
      let done = null;
      for (let i = 0; i < 4 && !done; i++) {
        const r = await api.googleComplete();
        if (r.status === "ok") done = r;
        else await sleep(1500);
      }
      if (!done) throw new ApiError(0, "google_not_connected");

      await updateSession({
        userId: done.userId,
        username: done.username,
        name: done.name,
        hasProfile: done.hasProfile,
        onboarded: done.existing && done.onboarded,
      });
      haptic.success();
      if (role === "creator") {
        await api.updateMe({ isCreator: true }).catch(() => {});
        await updateSession({ mode: "creator" });
      } else {
        await updateSession({ mode: "fan" });
      }
      if (done.existing && done.onboarded) {
        if (role === "creator") router.replace("/creator");
        else router.replace(done.hasProfile ? "/bump" : "/sync"); // signed back in
        return;
      }

      // 4. YouTube in the same sign-in moment. Composio's managed Google apps are split by
      //    product, so this is a second (quick) Google screen. Skipping it is fine; the
      //    sync screen pulls YouTube automatically when it's connected.
      try {
        const yt = await api.syncConnect("youtube", returnUrl);
        if (yt.redirectUrl && !yt.alreadyConnected) {
          await runConsent(yt.redirectUrl, returnUrl, async () => (await api.syncStatus()).detail?.youtube);
        }
      } catch {
        // Not fatal: YouTube can still be connected from the sync screen.
      }

      setName(done.name);
      setVia("google");
      setStage("details");
    } catch (e) {
      setError(errorCopy(e));
      haptic.error();
    } finally {
      setLoading(false);
    }
  }

  async function finish() {
    setLoading(true);
    setError(null);
    try {
      const details = { name: name.trim(), phone, ig: ig.trim() || undefined, discoverable };
      if (via === "google" && getSession()) {
        const res = await api.updateMe(details);
        await updateSession({ name: details.name, onboarded: true, ...(res.username ? { username: res.username } : {}) });
      } else {
        const res = await api.join({ ...details, creator });
        await saveSession({ secret: res.secret, userId: res.userId, username: res.username, name: details.name, items: [], hasProfile: false, onboarded: true });
      }
      if (photo) await uploadPhoto(photo).catch(() => {}); // a failed photo never blocks signup
      haptic.success();
      if (role === "creator") {
        await api.updateMe({ isCreator: true }).catch(() => {});
        await updateSession({ mode: "creator" });
        router.replace("/creator");
        return;
      }
      await updateSession({ mode: "fan" });
      router.replace("/people"); // "people you've met" (skips itself if nobody's found)
    } catch (e) {
      setError(errorCopy(e));
      haptic.error();
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.paper }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space(6), gap: space(6) }} keyboardShouldPersistTaps="handled">
          {stage === "start" && role === null ? (
            <>
              <View style={{ alignItems: "center", marginTop: space(8) }}>
                <Puck3D mood="idle" size={170} />
              </View>
              <View style={{ gap: space(2) }}>
                <Title>Can I get your Vibe-Rater?</Title>
                <Body muted>Which side are you on?</Body>
              </View>
              <RoleCard
                emoji="👋"
                title="I’m here to meet people"
                sub="Bump phones, find who shares your vibe at events, get vouched in."
                onPress={() => setRole("fan")}
              />
              <View style={{ gap: space(2), marginTop: -space(2) }}>
                <OfferBadge />
                <Body muted style={{ fontSize: 14 }}>{offerLong(creatorFirst)}</Body>
              </View>
              <RoleCard
                emoji="★"
                title="I’m a creator"
                sub="Run your community IRL: drop events, Pod time, perks, and see your Audience DNA."
                onPress={() => setRole("creator")}
              />
              {creator ? <Body muted style={{ textAlign: "center" }}>Vibe Pass from @{creator}</Body> : null}
              {error ? <Text style={{ fontFamily: font.bold, color: color.tomatoDeep, fontSize: 15, textAlign: "center" }}>{error}</Text> : null}
            </>
          ) : stage === "start" ? (
            <>
              <View style={{ alignItems: "center", marginTop: space(8) }}>
                <Puck3D mood={error ? "sad" : loading ? "thinking" : "idle"} size={170} />
              </View>
              <View style={{ gap: space(2) }}>
                <Title>{role === "creator" ? "Bring your crew IRL." : "Can I get your Vibe-Rater?"}</Title>
                <Body muted>
                  {role === "creator"
                    ? "Sign in, then drop events to your fans, match them in colour pods, and see what they’re into."
                    : "Bump phones with someone new. See who they know that you’d actually click with. Get vouched in."}
                </Body>
              </View>
              {role === "fan" ? (
                <Card bg={color.sunshine}>
                  <View style={{ gap: space(2) }}>
                    <OfferBadge style={{ backgroundColor: color.white }} />
                    <Text style={{ fontFamily: font.black, fontSize: 18, color: color.ink }}>{offerLong(creatorFirst)}</Text>
                  </View>
                </Card>
              ) : null}
              {error ? <Text style={{ fontFamily: font.bold, color: color.tomatoDeep, fontSize: 15 }}>{error}</Text> : null}
              <GoogleButton onPress={continueWithGoogle} loading={loading} />
              <Body muted style={{ fontSize: 13, textAlign: "center" }}>
                We read your YouTube subs and who you’ve met on your calendar to find your people. What you sync is saved to your profile.
              </Body>
              <Pressable
                onPress={() => {
                  setVia("phone");
                  setStage("details");
                }}
                style={{ alignSelf: "center", padding: space(2) }}
              >
                <Text style={{ fontFamily: font.bold, fontSize: 15, color: color.ink, textDecorationLine: "underline" }}>
                  No Google? Use your phone instead
                </Text>
              </Pressable>
              <Pressable onPress={() => setRole(null)} style={{ alignSelf: "center", padding: space(1) }}>
                <Text style={{ fontFamily: font.bold, fontSize: 14, color: color.greyDeep }}>
                  ← {role === "creator" ? "Actually, I’m here to meet people" : "Actually, I’m a creator"}
                </Text>
              </Pressable>
              {creator ? <Body muted style={{ textAlign: "center" }}>Vibe Pass from @{creator}</Body> : null}
            </>
          ) : (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space(4), marginTop: space(4) }}>
                <Pressable accessibilityRole="button" accessibilityLabel="Add a profile photo" onPress={pickPhoto}>
                  <Avatar uri={photo?.uri} name={name || "?"} size={92} ring={photo ? color.tomato : color.sunshine} shadow />
                  <View style={{ position: "absolute", right: 2, bottom: 6, width: 34, height: 34, borderRadius: 17, borderWidth: border, borderColor: color.ink, backgroundColor: color.tomato, alignItems: "center", justifyContent: "center" }}>
                    <Text style={{ fontFamily: font.black, fontSize: 20, lineHeight: 22, color: color.white }}>{photo ? "✓" : "+"}</Text>
                  </View>
                </Pressable>
                <View style={{ flex: 1, gap: space(1) }}>
                  <Title style={{ fontSize: 30 }}>{via === "google" && name ? `Hey ${name.split(" ")[0]}.` : "Almost there."}</Title>
                  <Body muted>{photo ? "Looking good. " : "Tap the circle to add your face. "}Intros arrive by text, so we need your number.</Body>
                </View>
              </View>

              <View style={{ gap: space(4) }}>
                {via === "phone" || !name ? (
                  <Field label="First name" value={name} onChangeText={setName} placeholder="Ana" autoComplete="given-name" textContentType="givenName" />
                ) : null}
                <Field
                  label="Phone (intros arrive by text)"
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="416 555 0123"
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  autoFocus={via === "google"}
                />
                <Field label="Instagram (optional)" value={ig} onChangeText={setIg} placeholder="@yourhandle" autoCapitalize="none" autoCorrect={false} />
              </View>

              <Card bg={color.paperDeep}>
                <Pressable onPress={() => setDiscoverable((d) => !d)} style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
                  <View style={{ flex: 1, gap: space(1) }}>
                    <Text style={{ fontFamily: font.bold, fontSize: 16, color: color.ink }}>Let friends introduce me</Text>
                    <Body muted style={{ fontSize: 14, lineHeight: 19 }}>
                      Friends of your friends can see a blurred card of you and ask someone you know to vouch. Your name stays hidden until that friend says yes.
                    </Body>
                  </View>
                  <Switch value={discoverable} onValueChange={setDiscoverable} trackColor={{ true: color.tomato, false: color.grey }} />
                </Pressable>
              </Card>

              {via === "google" ? (
                <Card bg={gmail === "done" ? color.sunshine : color.white}>
                  <View style={{ gap: space(2) }}>
                    <Text style={{ fontFamily: font.bold, fontSize: 16, color: color.ink }}>
                      {gmail === "done" ? "Inbox connected ✓" : "Find more of your people (optional)"}
                    </Text>
                    <Body muted style={{ fontSize: 14, lineHeight: 19 }}>
                      Gmail tells us who you email and which apps you live in (Strava, Beli, RA, DICE…). We only read
                      senders and recipients, and nothing from your inbox is stored.
                    </Body>
                    {gmail !== "done" ? (
                      <ChunkyButton
                        title={gmail === "busy" ? "Connecting…" : gmail === "skipped" ? "Try Gmail again" : "Connect Gmail"}
                        variant="paper"
                        small
                        loading={gmail === "busy"}
                        onPress={connectGmail}
                      />
                    ) : null}
                  </View>
                </Card>
              ) : null}

              {error ? <Text style={{ fontFamily: font.bold, color: color.tomatoDeep, fontSize: 15 }}>{error}</Text> : null}
              <ChunkyButton title="Get my Vibe-Rater" onPress={finish} disabled={!canSubmit} loading={loading} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** One of the two "which side are you on?" choices on the first screen. */
function RoleCard({ emoji, title, sub, onPress }: { emoji: string; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => {
        haptic.select();
        onPress();
      }}
    >
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
          <Text style={{ fontSize: 34 }}>{emoji}</Text>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontFamily: font.black, fontSize: 19, color: color.ink }}>{title}</Text>
            <Body muted style={{ fontSize: 14 }}>{sub}</Body>
          </View>
          <Text style={{ fontFamily: font.black, fontSize: 22, color: color.ink }}>›</Text>
        </View>
      </Card>
    </Pressable>
  );
}

/** White chunky button with the Google "G" (same press-down feel as ChunkyButton). */
function GoogleButton({ onPress, loading }: { onPress: () => void; loading: boolean }) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Continue with Google"
      disabled={loading}
      onPressIn={() => {
        setPressed(true);
        haptic.tap();
      }}
      onPressOut={() => setPressed(false)}
      onPress={onPress}
      style={{ paddingBottom: shadowOffset, paddingRight: shadowOffset }}
    >
      <View style={{ position: "absolute", top: shadowOffset, left: shadowOffset, right: 0, bottom: 0, backgroundColor: color.ink, borderRadius: radius.md }} />
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: space(3),
          backgroundColor: color.white,
          borderWidth: border,
          borderColor: color.ink,
          borderRadius: radius.md,
          paddingVertical: space(4),
          transform: [{ translateX: pressed ? shadowOffset : 0 }, { translateY: pressed ? shadowOffset : 0 }],
          opacity: loading ? 0.7 : 1,
        }}
      >
        <Svg width={22} height={22} viewBox="0 0 48 48">
          <Path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.8 6C12.3 13.4 17.6 9.5 24 9.5z" />
          <Path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
          <Path fill="#FBBC05" d="M10.4 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.8-6z" />
          <Path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.4 0-11.7-3.9-13.6-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z" />
        </Svg>
        <Text style={{ fontFamily: font.black, fontSize: 18, color: color.ink }}>{loading ? "Connecting…" : "Continue with Google"}</Text>
      </View>
    </Pressable>
  );
}
