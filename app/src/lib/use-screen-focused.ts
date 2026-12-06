import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

/**
 * True while this screen is focused. Tabs keep screens mounted in the background,
 * so 3D views use this to keep only ONE GL canvas alive at a time (several at once
 * can stop drawing, at least in the iOS Simulator).
 */
export function useScreenFocused(): boolean {
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  return focused;
}
