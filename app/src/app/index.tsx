import { Redirect } from "expo-router";
import { useSession } from "@/lib/session";

export default function Index() {
  const { session } = useSession();
  if (!session || session.onboarded === false) return <Redirect href="/welcome" />;
  if (session.mode === "creator") return <Redirect href="/creator" />;
  if (!session.hasProfile) return <Redirect href="/sync" />;
  return <Redirect href="/bump" />;
}
