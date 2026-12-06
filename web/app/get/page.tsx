// /get — where the "here's your link" text lands. Opens the app (Expo Go during the
// hackathon: EXPO_URL, e.g. exp://<host>:8081), with an Expo Go install link as a fallback.
export const dynamic = "force-dynamic";

const ink = "#1a1a1a";
const paper = "#fff6e9";
const tomato = "#ff5a36";

export default function Get() {
  const appUrl = process.env.EXPO_URL ?? "exp://localhost:8081";
  const btn = {
    display: "block", textAlign: "center" as const, textDecoration: "none", fontWeight: 900, fontSize: 20,
    padding: "18px 20px", borderRadius: 14, border: `2px solid ${ink}`, boxShadow: `4px 4px 0 ${ink}`,
  };
  return (
    <main style={{ minHeight: "100dvh", background: paper, color: ink, fontFamily: "system-ui, sans-serif", padding: "48px 20px" }}>
      <div style={{ maxWidth: 420, margin: "0 auto", display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ fontSize: 56 }}>🎟️</div>
        <h1 style={{ fontSize: 40, lineHeight: 1.05, margin: 0, letterSpacing: -1 }}>Your Vibe Pass is ready.</h1>
        <p style={{ fontSize: 18, lineHeight: 1.4, margin: 0 }}>
          Open Vibe-Rater, tap <b>Continue with Google</b> with the same email you gave Stan, and you&apos;re in.
        </p>
        <a href={appUrl} style={{ ...btn, background: tomato, color: "#fff" }}>Open Vibe-Rater</a>
        <a href="https://apps.apple.com/app/expo-go/id982107779" style={{ ...btn, background: "#fff", color: ink, fontSize: 16 }}>
          First time? Get Expo Go, then tap above
        </a>
        <p style={{ fontSize: 13, opacity: 0.6, margin: 0 }}>We never store your playlists, subscriptions or inbox. Just a vibe.</p>
      </div>
    </main>
  );
}
