// Keeps this phone's saved copy of my name + photo in step with the server. The tab bar and
// creator header draw my face from the saved session, which used to refresh only when the
// Me tab was opened: so a renamed account or a new photo kept showing a stale initial
// ("J") everywhere else. Refreshes on launch, on sign-in, and whenever the app comes back.
import { useEffect } from "react";
import { AppState } from "react-native";
import { api } from "@/lib/api";
import { getSession, updateSession, useSession } from "@/lib/session";

async function refresh() {
  const s = getSession();
  if (!s) return;
  try {
    const m = await api.me();
    const cur = getSession();
    if (!cur || cur.userId !== s.userId) return; // signed out / switched meanwhile
    if (cur.name !== m.name || (cur.avatarUrl ?? null) !== (m.avatarUrl ?? null)) {
      await updateSession({ name: m.name, avatarUrl: m.avatarUrl ?? null });
    }
  } catch {
    // offline: keep what we have, try again next time
  }
}

export function ProfileSync() {
  const { session } = useSession();
  const userId = session?.userId ?? null;
  useEffect(() => {
    if (!userId) return;
    void refresh();
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active") void refresh();
    });
    return () => sub.remove();
  }, [userId]);
  return null;
}
