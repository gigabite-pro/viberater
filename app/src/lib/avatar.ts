// Profile photo: pick (camera or library, square crop), shrink on the phone to a 512px
// JPEG plus an 8px "tiny", upload both. Blurred 2nd-degree cards only ever get the tiny.
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Alert } from "react-native";
import { api, apiBase } from "./api";
import { getSession, updateSession } from "./session";

export interface PickedPhoto {
  /** Local file for instant preview. */
  uri: string;
  jpeg: string;
  tiny: string;
}

/** Server photo URLs are relative; data: and file: URIs pass through. */
export function avatarSrc(url?: string | null): string | null {
  if (!url) return null;
  return /^(https?|data|file):/.test(url) ? url : apiBase() + url;
}

async function render(uri: string, width: number, compress: number): Promise<{ uri: string; base64: string }> {
  const ref = await ImageManipulator.manipulate(uri).resize({ width }).renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
  if (!out.base64) throw new Error("encode_failed");
  return { uri: out.uri, base64: out.base64 };
}

async function pick(from: "camera" | "library"): Promise<PickedPhoto | null> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  };
  if (from === "camera") {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return null;
  }
  const res = from === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = res.canceled ? null : res.assets[0];
  if (!asset) return null;
  const [big, tiny] = await Promise.all([render(asset.uri, 512, 0.8), render(asset.uri, 8, 0.7)]);
  return { uri: big.uri, jpeg: big.base64, tiny: tiny.base64 };
}

/** Action sheet: camera / library (/ remove). Resolves with the photo, or null if cancelled. */
export function choosePhoto(opts: { canRemove?: boolean } = {}): Promise<PickedPhoto | "remove" | null> {
  return new Promise((resolve) => {
    const run = (from: "camera" | "library") =>
      pick(from).then(resolve, () => {
        Alert.alert("That photo didn’t take", "Try another one?");
        resolve(null);
      });
    Alert.alert("Your face, please", "Intros land better when people know who to look for.", [
      { text: "Take a photo", onPress: () => run("camera") },
      { text: "Choose from library", onPress: () => run("library") },
      ...(opts.canRemove ? [{ text: "Remove photo", style: "destructive" as const, onPress: () => resolve("remove") }] : []),
      { text: "Cancel", style: "cancel", onPress: () => resolve(null) },
    ]);
  });
}

export async function uploadPhoto(photo: PickedPhoto): Promise<string> {
  const { avatarUrl } = await api.setAvatar({ jpeg: photo.jpeg, tiny: photo.tiny });
  if (getSession()) await updateSession({ avatarUrl });
  return avatarUrl;
}

/** Full flow for an existing account. Returns the new URL, null if removed, undefined if cancelled. */
export async function changeAvatar(current?: string | null): Promise<string | null | undefined> {
  const choice = await choosePhoto({ canRemove: Boolean(current) });
  if (choice === null) return undefined;
  if (choice === "remove") {
    await api.removeAvatar();
    await updateSession({ avatarUrl: null });
    return null;
  }
  return uploadPhoto(choice);
}
