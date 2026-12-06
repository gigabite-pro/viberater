// /get — where the "here's who" text lands. With ?t=<signed token> it's personal: the lead's
// blurred matches in the creator's community (why they'd click, who's going) and their
// ticket, all of which unlock in the app. Without a token it's the plain "open the app" page.
// Opens the app via EXPO_URL (viberater:// in production, the standalone build).
import { OFFER_BADGE, offerLong } from "@viberater/shared";
import { sql } from "@/lib/db";
import { firstName } from "@/lib/http";
import { readTeaserToken, teaserFor, type Teaser } from "@/lib/teaser";

export const dynamic = "force-dynamic";

const ink = "#111111";
const paper = "#FAF7F0";
const tomato = "#FF4F1F";
const sunshine = "#FFC93C";
const BLOBS = ["#FF4F1F", "#FFC93C", "#2FBF71", "#7C5CFF", "#FF7AB6", "#3BA9FF"];

const btn = {
  display: "block", textAlign: "center" as const, textDecoration: "none", fontWeight: 900, fontSize: 20,
  padding: "18px 20px", borderRadius: 14, border: `2px solid ${ink}`, boxShadow: `4px 4px 0 ${ink}`,
};
const chip = {
  alignSelf: "flex-start" as const, display: "inline-block", fontWeight: 900, fontSize: 14, padding: "6px 12px",
  borderRadius: 999, border: `2px solid ${ink}`, background: sunshine,
};
const card = { border: `2px solid ${ink}`, borderRadius: 18, boxShadow: `4px 4px 0 ${ink}`, background: "#fff", padding: 16, boxSizing: "border-box" as const, minWidth: 0 };

function Headline({ t }: { t: Teaser }) {
  if (t.label && t.sameItem > 0) {
    return <>{t.sameItem} {t.sameItem === 1 ? "person" : "people"} in {t.creator}&apos;s crew {t.sameItem === 1 ? "is" : "are"} into <span style={{ background: sunshine, padding: "0 6px" }}>{t.label}</span> too.</>;
  }
  if (t.topic && t.sameVibe > 0) {
    return <>{t.sameVibe} {t.sameVibe === 1 ? "person" : "people"} in {t.creator}&apos;s crew {t.sameVibe === 1 ? "is" : "are"} into <span style={{ background: sunshine, padding: "0 6px" }}>{t.topic}</span> like you.</>;
  }
  return <>{t.fans} people are already in {t.creator}&apos;s crew.</>;
}

export default async function Get({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t: token } = await searchParams;
  const appUrl = process.env.EXPO_URL ?? "exp://localhost:8081";
  const userId = readTeaserToken(token);
  const t = userId ? await teaserFor(userId).catch(() => null) : null;
  // No token: the Stan creator this deployment runs for (STAN_CREATOR), for "Join Maya's community…".
  const host = t
    ? null
    : await sql<{ name: string }[]>`select name from users where username = ${process.env.STAN_CREATOR ?? "maya"} and is_creator`
        .then((r) => (r[0] ? firstName(r[0].name) : null))
        .catch(() => null);

  return (
    <main style={{ minHeight: "100dvh", background: paper, color: ink, fontFamily: "system-ui, -apple-system, sans-serif", padding: "36px 16px 48px", overflowX: "hidden", boxSizing: "border-box", width: "100%" }}>
      <div style={{ maxWidth: 440, width: "100%", minWidth: 0, margin: "0 auto", display: "flex", flexDirection: "column", gap: 18 }}>
        {t ? (
          <>
            <div style={{ fontFamily: "ui-monospace, Menlo, monospace", fontSize: 13, fontWeight: 700 }}>{t.creator.toUpperCase()}&apos;S VIBE PASS</div>
            <div style={{ ...card, background: tomato, color: "#fff", display: "flex", flexDirection: "column", gap: 10 }}>
              <span style={{ ...chip, color: ink }}>{OFFER_BADGE}</span>
              <div style={{ fontWeight: 900, fontSize: 22, lineHeight: 1.2 }}>{offerLong(t.creator)}</div>
            </div>
            <h1 style={{ fontSize: "clamp(26px, 8vw, 36px)", lineHeight: 1.08, margin: 0, letterSpacing: -1, overflowWrap: "anywhere" }}>
              <Headline t={t} />
            </h1>
            {t.event && t.going > 0 ? (
              <p style={{ fontSize: 18, margin: 0 }}>
                {t.going} of them {t.going === 1 ? "is" : "are"} going to <b>{t.event}</b> 👀
              </p>
            ) : null}

            {t.people.length > 0 ? (
              <div style={{ ...card, display: "flex", flexDirection: "column", gap: 12 }}>
                {t.people.map((p, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div
                      style={{
                        width: 46, height: 46, borderRadius: 23, border: `2px solid ${ink}`, overflow: "hidden", flexShrink: 0,
                        background: p.tiny ? `center / cover no-repeat url(${p.tiny})` : BLOBS[i % BLOBS.length],
                        filter: "blur(5px)", transform: "scale(1.05)",
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 900, fontSize: 17, letterSpacing: 2 }}>{p.initial}•••••</div>
                      <div style={{ fontSize: 14, opacity: 0.75 }}>{p.why}</div>
                    </div>
                    {p.going ? (
                      <div style={{ fontSize: 12, fontWeight: 800, border: `2px solid ${ink}`, borderRadius: 999, padding: "3px 8px", background: tomato, color: "#fff", flexShrink: 0 }}>
                        going
                      </div>
                    ) : null}
                  </div>
                ))}
                <div style={{ fontSize: 13, opacity: 0.6, textAlign: "center" }}>🔒 Names unlock in the app</div>
              </div>
            ) : null}

            {t.ticket ? (
              <div style={{ ...card, background: sunshine, display: "flex", alignItems: "center", gap: 14 }}>
                <div style={{ fontSize: 40 }}>🎟️</div>
                <div>
                  <div style={{ fontFamily: "ui-monospace, Menlo, monospace", fontWeight: 800, fontSize: 13 }}>
                    TICKET #{String(t.ticket.code).padStart(3, "0")}
                  </div>
                  <div style={{ fontWeight: 900, fontSize: 20 }}>{t.ticket.title}</div>
                  <div style={{ fontWeight: 900, fontSize: 16, marginTop: 2 }}>20% off for Vibe-Rater members</div>
                  <div style={{ fontSize: 14 }}>Saved for you. Check in from the app to unlock it.</div>
                </div>
              </div>
            ) : null}

            <a href={appUrl} style={{ ...btn, background: tomato, color: "#fff" }}>See who · open Vibe-Rater</a>
            <p style={{ fontSize: 14, margin: 0, opacity: 0.75, textAlign: "center" }}>
              Sign in with Google using the email you gave Stan.
            </p>
          </>
        ) : (
          <>
            <div style={{ fontSize: 56 }}>🎟️</div>
            <h1 style={{ fontSize: 40, lineHeight: 1.05, margin: 0, letterSpacing: -1 }}>Your Vibe Pass is ready.</h1>
            <span style={chip}>{OFFER_BADGE}</span>
            <p style={{ fontSize: 20, fontWeight: 900, lineHeight: 1.3, margin: 0 }}>{offerLong(host)}</p>
            <p style={{ fontSize: 18, lineHeight: 1.4, margin: 0 }}>
              Open Vibe-Rater, tap <b>Continue with Google</b> with the same email you gave Stan, and you&apos;re in.
            </p>
            <a href={appUrl} style={{ ...btn, background: tomato, color: "#fff" }}>Open Vibe-Rater</a>
          </>
        )}
        <p style={{ fontSize: 13, opacity: 0.6, margin: 0 }}>We never store your playlists, subscriptions or inbox. Just a vibe.</p>
      </div>
    </main>
  );
}
