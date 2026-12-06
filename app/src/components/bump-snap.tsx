// The 20-second bump photo. Opens right after two phones pair: a selfie camera with a big
// countdown. Skipping or running out of time changes nothing (you're still connected).
// Taking it saves the photo on the connection, makes it a warm intro bridge, and at an
// event with a creator perk, unlocks that perk for both of you.
import { CameraView, useCameraPermissions, type CameraType } from "expo-camera";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Linking, Modal, Pressable, Text, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { Body, ChunkyButton } from "@/components/ui";
import { api, ApiError, type BumpPerk } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { sound } from "@/lib/sounds";
import { border, color, font, radius, space } from "@/theme";

const SECONDS = 20;

export interface SnapResult {
  uri: string;
  perk: BumpPerk | null;
}

type Phase = "camera" | "uploading" | "done" | "timeout" | "failed";

export function BumpSnap({
  partner,
  onClose,
}: {
  partner: { id: string; name: string } | null;
  onClose: (result: SnapResult | null) => void;
}) {
  const [perm, requestPerm] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [left, setLeft] = useState(SECONDS);
  const [phase, setPhase] = useState<Phase>("camera");
  const [facing, setFacing] = useState<CameraType>("front");
  const [result, setResult] = useState<SnapResult | null>(null);
  const open = partner !== null;

  // The parent remounts this per partner (key), so state starts fresh each bump.
  useEffect(() => {
    if (open && perm && !perm.granted && perm.canAskAgain) void requestPerm();
  }, [open, perm, requestPerm]);

  // The countdown only runs while the camera is up.
  useEffect(() => {
    if (!open || phase !== "camera") return;
    const t = setInterval(() => {
      setLeft((s) => {
        const next = s - 1;
        if (next <= 5 && next > 0) haptic.tick();
        if (next <= 0) {
          setPhase("timeout");
          haptic.warning();
        }
        return Math.max(0, next);
      });
    }, 1000);
    return () => clearInterval(t);
  }, [open, phase]);

  // The captured shot, kept so a failed upload can be retried without re-shooting.
  const shot = useRef<{ uri: string; base64: string } | null>(null);
  const [hasShot, setHasShot] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const fail = (stage: string, err: unknown) => {
    const msg = `${stage}: ${err instanceof Error ? `${err.name} ${err.message}` : String(err)}`;
    console.warn("bump photo failed", msg);
    setWhy(msg);
    setPhase("failed");
    haptic.error();
  };

  async function upload() {
    if (!partner || !shot.current) return;
    setPhase("uploading");
    try {
      const res = await api.bumpPhoto(partner.id, shot.current.base64);
      setResult({ uri: shot.current.uri, perk: res.perk });
      setPhase("done");
      void haptic.celebrate();
    } catch (err) {
      fail("upload", err instanceof ApiError ? new Error(`${err.status} ${err.code}`) : err);
    }
  }

  async function shoot() {
    if (!partner || !cam.current || phase !== "camera" || !ready) return;
    haptic.bump();
    sound.shutter();
    setPhase("uploading");
    try {
      const pic = await cam.current.takePictureAsync({ quality: 0.8, skipProcessing: false });
      const ref = await ImageManipulator.manipulate(pic.uri).resize({ width: 900 }).renderAsync();
      const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.72, base64: true });
      if (!out.base64) throw new Error("encode_failed");
      shot.current = { uri: out.uri, base64: out.base64 };
      setHasShot(true);
    } catch (err) {
      fail("capture", err);
      return;
    }
    await upload();
  }

  const close = () => onClose(phase === "done" ? result : null);

  return (
    <Modal visible={open} animationType="slide" presentationStyle="fullScreen" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: color.ink }}>
        {phase === "camera" && perm?.granted ? (
          <CameraView
            ref={cam}
            style={{ flex: 1 }}
            facing={facing}
            mirror={facing === "front"}
            onCameraReady={() => setReady(true)}
            onMountError={(e) => fail("camera", new Error(e.message))}
          />
        ) : (
          <View style={{ flex: 1 }} />
        )}

        <SafeAreaView style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, padding: space(5), justifyContent: "space-between" }}>
          {/* Top: title + countdown */}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
            <View style={{ flex: 1, gap: space(1) }}>
              <Text style={{ fontFamily: font.black, fontSize: 28, color: color.white, letterSpacing: -0.5 }}>
                Snap a pic with {partner?.name ?? "them"}!
              </Text>
              <Text style={{ fontFamily: font.bold, fontSize: 14, color: color.white, opacity: 0.85 }}>
                Optional. It saves the moment and makes them a warm intro.
              </Text>
            </View>
            {phase === "camera" ? (
              <View
                style={{
                  width: 74,
                  height: 74,
                  borderRadius: 37,
                  borderWidth: 4,
                  borderColor: left <= 5 ? color.tomato : color.sunshine,
                  backgroundColor: "rgba(0,0,0,0.45)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontFamily: font.monoBold, fontSize: 30, color: color.white }}>{left}</Text>
              </View>
            ) : null}
          </View>

          {/* Middle: states */}
          <View style={{ alignItems: "center", gap: space(4) }}>
            {phase === "camera" && perm && !perm.granted ? (
              <Body style={{ color: color.white, textAlign: "center" }}>No camera access, no problem. You&apos;re still connected.</Body>
            ) : null}
            {phase === "uploading" ? <ActivityIndicator color={color.white} size="large" /> : null}
            {phase === "timeout" || phase === "failed" ? (
              <Body style={{ color: color.white, textAlign: "center" }}>
                {phase === "timeout" ? "Time's up." : "That one didn't save."} You and {partner?.name} are still connected.
              </Body>
            ) : null}
            {__DEV__ && phase === "failed" && why ? (
              <Text style={{ fontFamily: font.mono, fontSize: 11, color: color.sunshine, textAlign: "center" }}>{why}</Text>
            ) : null}
            {phase === "done" && result ? (
              <Animated.View entering={ZoomIn.springify().damping(11)} style={{ alignItems: "center", gap: space(4), alignSelf: "stretch" }}>
                <View style={{ backgroundColor: color.white, padding: space(3), paddingBottom: space(8), borderRadius: radius.sm, transform: [{ rotate: "-3deg" }] }}>
                  <View style={{ width: 230, height: 230, backgroundColor: color.paperDeep }}>
                    <Image source={{ uri: result.uri }} style={{ width: 230, height: 230 }} />
                  </View>
                </View>
                <Text style={{ fontFamily: font.black, fontSize: 22, color: color.white, textAlign: "center" }}>
                  Saved to you + {partner?.name} 📸
                </Text>
                {result.perk ? (
                  <View style={{ alignSelf: "stretch", backgroundColor: color.sunshine, borderWidth: border, borderColor: color.ink, borderRadius: radius.lg, padding: space(4), gap: space(2) }}>
                    <Text style={{ fontFamily: font.monoBold, fontSize: 12, color: color.ink }}>
                      🎁 {result.perk.creator.toUpperCase()} UNLOCKED · {result.perk.event.toUpperCase()}
                    </Text>
                    <Text style={{ fontFamily: font.black, fontSize: 20, color: color.ink }}>{result.perk.title}</Text>
                    <Text style={{ fontFamily: font.medium, fontSize: 14, color: color.ink }}>You both got it. Check your texts.</Text>
                    {result.perk.url ? (
                      <ChunkyButton title="Open it" variant="ink" small onPress={() => void Linking.openURL(result.perk!.url!)} />
                    ) : null}
                  </View>
                ) : null}
              </Animated.View>
            ) : null}
          </View>

          {/* Bottom: shutter / actions */}
          {phase === "camera" && perm?.granted ? (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Pressable onPress={close} hitSlop={12}>
                <Text style={{ fontFamily: font.bold, fontSize: 17, color: color.white }}>Skip</Text>
              </Pressable>
              <Pressable
                onPress={() => void shoot()}
                accessibilityRole="button"
                accessibilityLabel="Take photo"
                disabled={!ready}
                style={{ width: 84, height: 84, borderRadius: 42, borderWidth: 6, borderColor: color.white, backgroundColor: ready ? color.tomato : color.grey }}
              />
              <Pressable
                onPress={() => {
                  haptic.select();
                  setReady(false);
                  setFacing((f) => (f === "front" ? "back" : "front"));
                }}
                hitSlop={12}
              >
                <Text style={{ fontFamily: font.bold, fontSize: 17, color: color.white }}>Flip</Text>
              </Pressable>
            </View>
          ) : phase === "uploading" ? (
            <View />
          ) : (
            <View style={{ gap: space(3) }}>
              {phase === "failed" && hasShot ? (
                <ChunkyButton title="Try again" variant="sunshine" onPress={() => void upload()} />
              ) : null}
              <ChunkyButton title={phase === "done" ? "Nice" : "Okay"} variant={phase === "failed" && hasShot ? "paper" : "sunshine"} onPress={close} />
            </View>
          )}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

