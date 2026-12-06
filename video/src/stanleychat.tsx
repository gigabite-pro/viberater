// The creator's real Stanley chat (iMessage, Dec 6), re-typeset from the user's screenshot for the
// creator scene. Text is verbatim except: the signed briefing link is masked, the bump-photo link and
// Stanley's notes about the user's profile are left out (tokens + personal details).
// Rendered once to public/live/stanley.png: npx remotion still src/index.ts StanleyChat public/live/stanley.png --scale=2
import React from "react";
import { AbsoluteFill } from "remotion";

const sf = "-apple-system, 'SF Pro Text', system-ui, sans-serif";

export function StanleyChat() {
  return (
    <AbsoluteFill style={{ width: 1000, height: 535, background: "#1E1E1E", fontFamily: sf, color: "#fff", padding: "18px 26px", gap: 14 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
        <div style={{ width: 54, height: 54, borderRadius: 27, background: "#8E8E93", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, fontWeight: 600 }}>S</div>
        <div style={{ background: "#2C2C2E", borderRadius: 14, padding: "3px 12px", fontSize: 17, fontWeight: 600 }}>Stanley ›</div>
        <div style={{ fontSize: 12, color: "#8E8E93" }}>Today 2:12 PM</div>
      </div>
      <div style={{ alignSelf: "flex-end", maxWidth: 760, background: "#0A84FF", borderRadius: 20, padding: "11px 15px", fontSize: 15.5, lineHeight: 1.36 }}>
        Hey Stanley 👋 Vibe-Rater recap from my live meetup "HackAI x Stan meetup" (Sun, Dec 6):
        <br />• 3 fans showed up, 1 bump photo, 3 claimed my perk
        <br />• The room was into: AI &amp; coding 100%
        <br />• All 22 fans: Run clubs 36%, Fashion &amp; streetwear 27%, Coffee crawls 27%
        <br />
        <br />Turn it into posts:
        <br />1. [IRL event] "Saturday 5K + coffee crawl: run, sip, then talk AI and startups"
        <br />2. [Short video] "Rating Toronto coffee spots by how fast I'd run there for a refill"
        <br />3. [Story poll] "Next Vibe Night theme: R&amp;B slow jams or hip-hop throwbacks?"
        <br />
        <br />Full audience briefing (7 days): <span style={{ textDecoration: "underline" }}>viberater-three.vercel.app/api/stanley/briefing?t=••••••</span>
        <br />Group totals only, no individual fan data. Remember this for my next posts.
      </div>
      <div style={{ alignSelf: "flex-start", maxWidth: 760, background: "#3A3A3C", borderRadius: 20, padding: "11px 15px", fontSize: 15.5, lineHeight: 1.36 }}>
        got the recap and the 7 day briefing, and i'll keep those numbers in mind for your next posts. the coffee crawl jump stands out: 43% of your newest 7 fans, up from 20% of the earlier ones. so that reel idea has real pull. i'll write all three, and i won't use the photo until the people in it say yes.
      </div>
    </AbsoluteFill>
  );
}
