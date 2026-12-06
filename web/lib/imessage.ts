// iMessage for the demo, free: the server runs on the demo Mac, sends through the
// Messages app via AppleScript, and reads replies ("YES 1") from Messages' own
// database (~/Library/Messages/chat.db).
//
// Requirements on the Mac (one-time, done by the user):
//   - Messages signed in to an Apple ID with iMessage on (a spare Apple ID is best).
//   - Automation permission: the app running `next dev` may control "Messages"
//     (macOS asks the first time a message is sent).
//   - Full Disk Access for the app running `next dev` (to read chat.db for replies).
// Enable with IMESSAGE_ENABLED=1 in web/.env.local. Only works when the server runs
// on that Mac (not on Vercel). Twilio stays the fallback for non-iMessage numbers.
import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
// IMESSAGE_CHAT_DB points the reader at another file (tests use a fake chat.db).
const CHAT_DB = process.env.IMESSAGE_CHAT_DB || join(homedir(), "Library", "Messages", "chat.db");

export function imessageEnabled(): boolean {
  return process.env.IMESSAGE_ENABLED === "1" && process.platform === "darwin";
}

// Recipient and text are passed as argv, never spliced into the script source,
// so message text can't inject AppleScript.
// Some Messages accounts throw (-10000) when asked their service type, which breaks
// `1st account whose service type = iMessage`, so walk them one by one.
const SEND_SCRIPT = [
  "on run argv",
  "  set targetHandle to item 1 of argv",
  "  set messageText to item 2 of argv",
  '  tell application "Messages"',
  "    set svc to missing value",
  "    repeat with a in accounts",
  "      try",
  "        if (service type of a is iMessage) and (enabled of a) then",
  "          set svc to contents of a",
  "          exit repeat",
  "        end if",
  "      end try",
  "    end repeat",
  '    if svc is missing value then error "No enabled iMessage account in Messages"',
  "    send messageText to participant targetHandle of svc",
  "  end tell",
  "end run",
];

// Texting a number on the SAME Apple ID as this Mac (e.g. testing with your own phone)
// echoes the message back as an "inbound" row. Remember recent outbound bodies so the
// reply watcher ignores those echoes.
const recentOutbound = new Map<string, number>();
const ECHO_WINDOW_MS = 5 * 60_000;

export function isEcho(text: string): boolean {
  const now = Date.now();
  for (const [body, at] of recentOutbound) if (now - at > ECHO_WINDOW_MS) recentOutbound.delete(body);
  return recentOutbound.has(text.trim());
}

/** Sends one iMessage. Throws if Messages can't (e.g. the number isn't on iMessage). */
export async function sendIMessage(to: string, body: string): Promise<void> {
  const args = SEND_SCRIPT.flatMap((line) => ["-e", line]);
  recentOutbound.set(body.trim(), Date.now());
  await run("/usr/bin/osascript", [...args, "--", to, body], { timeout: 15_000 });
}

export interface SendFailure {
  /** Short code, safe to log and send to the server (never the number or the text). */
  code: string;
  /** This number can't be reached over iMessage: retrying won't help. */
  permanent: boolean;
  /** The Mac can't send anything right now (permission, signed out): not this message's fault. */
  relayFault: boolean;
}

/** Turns an osascript failure into a code. Reads only stderr: err.message also holds the
 *  command line, which includes the number and the text. */
export function classifySendError(err: unknown): SendFailure {
  const e = (err ?? {}) as { killed?: boolean; signal?: string | null; stderr?: unknown };
  const stderr = typeof e.stderr === "string" ? e.stderr : "";
  if (e.killed || e.signal) return { code: "timeout", permanent: false, relayFault: false };
  if (/-1743|not allowed to send/i.test(stderr)) return { code: "automation_denied", permanent: false, relayFault: true };
  if (/No enabled iMessage account/i.test(stderr)) return { code: "no_imessage_account", permanent: false, relayFault: true };
  if (/-1728|-1700|Can.t get participant|Can.t get buddy/i.test(stderr)) return { code: "not_imessage", permanent: true, relayFault: false };
  return { code: "osascript_error", permanent: false, relayFault: false };
}

// ---------------------------------------------------------------- health

export interface IMessageStatus {
  enabled: boolean;
  /** Messages has an enabled iMessage account we can drive (Automation permission). */
  send: { ok: boolean; reason?: string };
  /** chat.db is readable (Full Disk Access for the app that launched the server). */
  replies: { ok: boolean; reason?: string };
}

/** Checks both halves without sending anything or reading any message content. */
export async function imessageStatus(): Promise<IMessageStatus> {
  if (!imessageEnabled()) {
    return { enabled: false, send: { ok: false, reason: "IMESSAGE_ENABLED is not 1" }, replies: { ok: false, reason: "IMESSAGE_ENABLED is not 1" } };
  }
  const send = await run("/usr/bin/osascript", [
    "-e", 'tell application "Messages"',
    "-e", "set n to 0",
    "-e", "repeat with a in accounts",
    "-e", "try",
    "-e", "if (service type of a is iMessage) and (enabled of a) then set n to n + 1",
    "-e", "end try",
    "-e", "end repeat",
    "-e", "return n",
    "-e", "end tell",
  ], { timeout: 10_000 })
    .then(({ stdout }) => (Number(stdout.trim()) > 0 ? { ok: true } : { ok: false, reason: "No enabled iMessage account in Messages" }))
    .catch((err: Error) => ({
      ok: false,
      reason: /not allowed|-1743/i.test(err.message)
        ? "Automation permission: allow the server's app to control Messages (System Settings > Privacy & Security > Automation)"
        : err.message.split("\n")[0],
    }));
  const replies = await query<{ max: number | null }>("SELECT MAX(ROWID) AS max FROM message")
    .then(() => ({ ok: true }))
    .catch((err: Error) => ({
      ok: false,
      reason: /authorization denied|unable to open/i.test(err.message)
        ? "No Full Disk Access: grant it to the app that runs `next dev` (Terminal/iTerm), then restart the server"
        : err.message.split("\n")[0].replace(/ SELECT[\s\S]*/, ""),
    }));
  return { enabled: true, send, replies };
}

// ---------------------------------------------------------------- replies

interface InboundRow {
  ROWID: number;
  guid: string | null;
  handle: string;
  text: string | null;
  body_hex: string | null;
  date: number | null;
}

export interface InboundMessage {
  rowId: number;
  /** chat.db's own message id (stable; used to dedupe on the server). */
  guid: string | null;
  from: string;
  /** null when the row has no readable text (attachments, reactions). */
  text: string | null;
  /** Unix ms, when chat.db has it. */
  at: number | null;
}

/** Newest message ROWID in chat.db (throws without Full Disk Access). */
export async function latestRowId(): Promise<number> {
  const [row] = await query<{ max: number | null }>("SELECT MAX(ROWID) AS max FROM message");
  return row?.max ?? 0;
}

// chat.db dates: nanoseconds (older macOS: seconds) since 2001-01-01.
const APPLE_EPOCH_MS = Date.UTC(2001, 0, 1);
function appleDateMs(d: number | null): number | null {
  if (!d) return null;
  return APPLE_EPOCH_MS + (d > 1e12 ? d / 1e6 : d * 1000);
}

/** Inbound (not from me) messages after `afterRowId`, oldest first. Reads only the sender
 *  handle, text and date of those rows. */
export async function readInboundSince(afterRowId: number, limit = 50): Promise<InboundMessage[]> {
  const rows = await query<InboundRow>(
    `SELECT m.ROWID, m.guid, h.id AS handle, m.text, hex(m.attributedBody) AS body_hex, m.date
       FROM message m JOIN handle h ON h.ROWID = m.handle_id
      WHERE m.ROWID > ${Math.trunc(Number(afterRowId))} AND m.is_from_me = 0
      ORDER BY m.ROWID ASC LIMIT ${Math.trunc(Number(limit))}`,
  );
  return rows.map((r) => ({
    rowId: r.ROWID,
    guid: r.guid,
    from: r.handle,
    text: r.text ?? (r.body_hex ? decodeAttributedBody(r.body_hex) : null),
    at: appleDateMs(r.date),
  }));
}

async function query<T>(sql: string): Promise<T[]> {
  const { stdout } = await run("/usr/bin/sqlite3", ["-readonly", "-json", CHAT_DB, sql], {
    timeout: 10_000,
    maxBuffer: 8 * 1024 * 1024,
  });
  const out = stdout.trim();
  return out ? (JSON.parse(out) as T[]) : [];
}

/**
 * On recent macOS the message text often lives only in `attributedBody`, a
 * serialized NSAttributedString ("typedstream"). The plain string follows the
 * "NSString" class marker as a length-prefixed UTF-8 run.
 */
export function decodeAttributedBody(hex: string): string | null {
  const buf = Buffer.from(hex, "hex");
  const marker = buf.indexOf(Buffer.from("NSString"));
  if (marker < 0) return null;
  let i = marker + "NSString".length;
  // skip the class-version bytes up to the '+' (0x2b) that starts the string
  const plus = buf.indexOf(0x2b, i);
  if (plus < 0 || plus - i > 8) return null;
  i = plus + 1;
  let len = buf[i];
  i += 1;
  if (len === 0x81) {
    len = buf.readUInt16LE(i);
    i += 2;
  } else if (len === 0x82) {
    len = buf.readUInt32LE(i);
    i += 4;
  }
  if (!len || i + len > buf.length) return null;
  return buf.subarray(i, i + len).toString("utf8");
}

let lastRowId: number | null = null;
let lastWarnAt = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let polling = false;

/**
 * Polls chat.db for new inbound messages and hands each to `onMessage`.
 * Starts from the newest existing row, so old conversations are never processed.
 * Only the sender handle and text of NEW messages are read.
 */
export function startIMessagePoller(onMessage: (from: string, text: string) => Promise<unknown>, everyMs = 2000) {
  if (timer) return;
  const tick = async () => {
    if (polling) return;
    polling = true;
    try {
      if (lastRowId === null) {
        lastRowId = await latestRowId();
        console.log("imessage: watching for replies (chat.db readable)");
        return;
      }
      for (const m of await readInboundSince(lastRowId)) {
        lastRowId = Math.max(lastRowId ?? 0, m.rowId);
        if (m.text && !isEcho(m.text)) await onMessage(m.from, m.text);
      }
    } catch (err) {
      // Most likely missing Full Disk Access. Warn at most once a minute, never message contents.
      if (Date.now() - lastWarnAt > 60_000) {
        lastWarnAt = Date.now();
        console.warn(
          "imessage: REPLIES ARE OFF. Can't read chat.db: grant Full Disk Access to the app running `next dev`, then restart it. Check GET /api/dev/imessage.",
          err instanceof Error ? err.message.split("\n")[0].replace(/ SELECT[\s\S]*/, "") : "unknown",
        );
      }
    } finally {
      polling = false;
    }
  };
  timer = setInterval(tick, everyMs);
  void tick();
}
