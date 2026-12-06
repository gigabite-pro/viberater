import {
  BricolageGrotesque_400Regular,
  BricolageGrotesque_500Medium,
  BricolageGrotesque_700Bold,
  BricolageGrotesque_800ExtraBold,
} from "@expo-google-fonts/bricolage-grotesque";
import { JetBrainsMono_500Medium, JetBrainsMono_700Bold } from "@expo-google-fonts/jetbrains-mono";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ProfileSync } from "@/components/profile-sync";
import { UwbResponder } from "@/components/uwb-responder";
import { loadSession } from "@/lib/session";
import { color } from "@/theme";

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    BricolageGrotesque_400Regular,
    BricolageGrotesque_500Medium,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });
  const [sessionLoaded, setSessionLoaded] = useState(false);

  useEffect(() => {
    loadSession().finally(() => setSessionLoaded(true));
  }, []);

  // A font that fails to download must not trap the app on the splash screen.
  const ready = (fontsLoaded || Boolean(fontError)) && sessionLoaded;
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);
  if (!ready) return null;

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.paper } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="welcome" />
        <Stack.Screen name="people" />
        <Stack.Screen name="sync" />
        <Stack.Screen name="receipt" />
        <Stack.Screen name="(main)" />
        <Stack.Screen name="graph" options={{ presentation: "fullScreenModal", animation: "fade_from_bottom" }} />
        <Stack.Screen name="find/[id]" options={{ presentation: "fullScreenModal" }} />
      </Stack>
      <ProfileSync />
      <UwbResponder />
    </>
  );
}
