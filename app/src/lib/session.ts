// Device session: the secret from /api/join plus the user's own item list.
// Items stay on the phone, in the same order as the uploaded hashes, so shared
// hash positions from the server can be decoded back into names locally.
import * as SecureStore from "expo-secure-store";
import { useSyncExternalStore } from "react";

export interface Session {
  secret: string;
  userId: string;
  username: string;
  name: string;
  /** Display names of hashed items, index-aligned with the uploaded hashes. */
  items: string[];
  hasProfile: boolean;
  /** False between "Continue with Google" and the phone step. Missing = legacy session (onboarded). */
  onboarded?: boolean;
  /** Signed photo URL (relative to the API). Cached here so the face shows instantly. */
  avatarUrl?: string | null;
  /** Which side of the app to open: the fan app (default) or creator mode. */
  mode?: "fan" | "creator";
}

const KEY = "vr.session.v1";
let current: Session | null = null;
let loaded = false;
const listeners = new Set<() => void>();

export async function loadSession(): Promise<Session | null> {
  if (!loaded) {
    const raw = await SecureStore.getItemAsync(KEY);
    current = raw ? (JSON.parse(raw) as Session) : null;
    loaded = true;
    listeners.forEach((l) => l());
  }
  return current;
}

export async function saveSession(next: Session | null): Promise<void> {
  current = next;
  loaded = true;
  if (next) await SecureStore.setItemAsync(KEY, JSON.stringify(next));
  else await SecureStore.deleteItemAsync(KEY);
  listeners.forEach((l) => l());
}

export async function updateSession(patch: Partial<Session>): Promise<void> {
  if (!current) return;
  await saveSession({ ...current, ...patch });
}

export function getSession(): Session | null {
  return current;
}

export function useSession(): { session: Session | null; loaded: boolean } {
  const session = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
  return { session, loaded };
}
