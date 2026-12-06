// Runs once when the Next.js server starts. Starts the iMessage reply watcher when
// IMESSAGE_ENABLED=1 (demo Mac only; see lib/imessage.ts).
// The `process.env.NEXT_RUNTIME === "nodejs"` check must wrap the import directly so
// the bundler drops the Node-only code (child_process) from the edge build.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
