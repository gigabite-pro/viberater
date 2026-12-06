// One vocabulary for haptics across the app, so every screen "feels" the same.
// Rule of thumb: taps tick, wins thump, misses buzz, and the big moments get a pattern.
import * as Haptics from "expo-haptics";

const fire = (p: Promise<void>) => void p.catch(() => {});
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const haptic = {
  /** Any chunky button press-in. */
  tap: () => fire(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Chips, toggles, tab switches, picker steps. */
  select: () => fire(Haptics.selectionAsync()),
  /** Something landed: a feed connected, profile synced, intro sent. */
  success: () => fire(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** Soft no: a bump missed, a quota hit, nothing found. */
  warning: () => fire(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  /** Hard no: network down, request failed. */
  error: () => fire(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  /** A bump spike was detected (before the server answers). */
  bump: () => fire(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  /** Light tick while dragging/spinning something 3D (call every ~30° or per node). */
  tick: () => fire(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)),

  /** Two phones paired: thump-thump, like a high five. */
  async paired() {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    await sleep(90);
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid).catch(() => {});
    await sleep(140);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },

  /** The unblur / "It's a vibe!" moment: a rising heartbeat. */
  async celebrate() {
    for (const [style, wait] of [
      [Haptics.ImpactFeedbackStyle.Light, 70],
      [Haptics.ImpactFeedbackStyle.Medium, 70],
      [Haptics.ImpactFeedbackStyle.Heavy, 160],
    ] as const) {
      await Haptics.impactAsync(style).catch(() => {});
      await sleep(wait);
    }
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },

  /** Hot match revealed (score >= 75): one strong thump. */
  hot: () => fire(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
};
