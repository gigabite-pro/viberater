#!/bin/zsh
# Double-click to (re)start the Vibe-Rater server from Terminal, so it inherits
# Terminal's Full Disk Access and can read iMessage replies from chat.db.
cd "$(dirname "$0")/.." || exit 1
if ! /usr/bin/sqlite3 -readonly ~/Library/Messages/chat.db "select 1" >/dev/null 2>&1; then
  echo "Terminal still has no Full Disk Access."
  echo "System Settings > Privacy & Security > Full Disk Access > turn on Terminal, quit Terminal (Cmd+Q), then double-click this again."
  exit 1
fi
OLD=$(lsof -tiTCP:3000 -sTCP:LISTEN)
if [ -n "$OLD" ]; then
  echo "Stopping the old server on port 3000 (pid $OLD)..."
  kill $OLD; sleep 2
fi
echo "Starting Vibe-Rater with iMessage replies on. Keep this window open."
npm run dev
