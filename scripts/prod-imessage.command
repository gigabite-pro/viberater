#!/bin/zsh
# Fast mode for the demo: a production build of the web server (requests in ~10 ms instead
# of ~300 ms in dev) with iMessage replies on. Double-click in Finder or run from Terminal.
# Terminal needs Full Disk Access (to read iMessage replies from chat.db).
# Code changes under web/ are NOT picked up live: run this again to rebuild (~1 min).
# For live-reload development use scripts/dev-imessage.command instead.
cd "$(dirname "$0")/.." || exit 1
if ! /usr/bin/sqlite3 -readonly ~/Library/Messages/chat.db "select 1" >/dev/null 2>&1; then
  echo "Terminal still has no Full Disk Access."
  echo "System Settings > Privacy & Security > Full Disk Access > turn on Terminal, quit Terminal (Cmd+Q), then double-click this again."
  exit 1
fi
cd web || exit 1
echo "Building the production server (about a minute)..."
NEXT_DIST_DIR=.next-prod npx next build --turbopack || { echo "Build failed: fix the error above, or use scripts/dev-imessage.command."; exit 1; }
OLD=$(lsof -tiTCP:3000 -sTCP:LISTEN)
if [ -n "$OLD" ]; then
  echo "Stopping the old server on port 3000 (pid $OLD)..."
  kill $OLD
  # Wait for the port to really be free (dev servers take a few seconds to let go).
  for i in {1..20}; do lsof -tiTCP:3000 -sTCP:LISTEN >/dev/null || break; sleep 0.5; done
  if lsof -tiTCP:3000 -sTCP:LISTEN >/dev/null; then kill -9 $(lsof -tiTCP:3000 -sTCP:LISTEN) 2>/dev/null; sleep 1; fi
fi
echo "Starting Vibe-Rater (production, iMessage replies on). Keep this window open."
NEXT_DIST_DIR=.next-prod npx next start -p 3000
echo ""
echo "The server stopped (see the error above). Run this script again, or use scripts/dev-imessage.command."
