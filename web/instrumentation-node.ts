// Node-only startup work, imported from instrumentation.ts.
// The iMessage reply watcher posts each new message to /api/dev/inbound (fresh code on
// every edit); only if that route can't be reached does it fall back to the copy of
// handleInboundSms loaded at startup.
import { randomBytes } from "node:crypto";
import { handleInboundSms } from "./lib/intros";
import { imessageEnabled, startIMessagePoller } from "./lib/imessage";

if (imessageEnabled()) {
  const token = randomBytes(16).toString("hex");
  process.env.VR_INBOUND_TOKEN = token;
  const url = `http://127.0.0.1:${process.env.PORT ?? 3000}/api/dev/inbound`;
  startIMessagePoller(async (from, text) => {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-vr-inbound-token": token },
        body: JSON.stringify({ from, body: text }),
      });
      // Only a missing route (404) falls through; any other answer means it was handled,
      // and retrying could double-text.
      if (res.status !== 404) {
        if (!res.ok) console.warn("imessage: inbound route returned", res.status);
        return;
      }
      console.warn("imessage: inbound route missing - handling in-process");
    } catch {
      console.warn("imessage: inbound route unreachable - handling in-process");
    }
    await handleInboundSms(from, text);
  });
}
