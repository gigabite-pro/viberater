#!/bin/zsh
# iMessage relay for a web server in the cloud (SMS_TRANSPORT=relay on the server).
# Double-click in Finder or run from Terminal; keep the window open. See CONTEXT.md §29.
#
# Config lives OUTSIDE the repo in ~/.viberater-relay/relay.env (created on first run):
#   RELAY_SERVER_URL=https://<your app>.vercel.app
#   RELAY_TOKEN=<same value as RELAY_TOKEN on the server>
# Terminal needs Full Disk Access (to read replies from chat.db) and permission to control
# Messages (macOS asks on the first send). The Mac is kept awake while this runs.
cd "$(dirname "$0")/.." || exit 1
CONF="$HOME/.viberater-relay/relay.env"
if [ ! -f "$CONF" ]; then
  mkdir -p "$HOME/.viberater-relay" && chmod 700 "$HOME/.viberater-relay"
  printf 'RELAY_SERVER_URL=\nRELAY_TOKEN=\n' > "$CONF" && chmod 600 "$CONF"
  echo "Created $CONF: fill in RELAY_SERVER_URL and RELAY_TOKEN, then run this again."
  open -e "$CONF" 2>/dev/null
  exit 1
fi
set -a; source "$CONF"; set +a
if [ "${RELAY_INBOUND:-1}" != "0" ] && ! /usr/bin/sqlite3 -readonly ~/Library/Messages/chat.db "select 1" >/dev/null 2>&1; then
  echo "Terminal has no Full Disk Access, so replies (YES/NO, VIBE) can't be read."
  echo "System Settings > Privacy & Security > Full Disk Access > turn on Terminal, quit Terminal (Cmd+Q), then run this again."
  exit 1
fi
echo "Starting the iMessage relay. Keep this window open (Ctrl+C to stop)."
while true; do
  # caffeinate -i: no idle sleep while the relay runs.
  caffeinate -i npx tsx scripts/imessage-relay.mts
  code=$?
  [ $code -eq 2 ] && { echo "Fix the config above ($CONF), then run this again."; exit 1; }
  [ $code -eq 0 ] && exit 0
  echo "Relay exited ($code); restarting in 5 s (Ctrl+C to stop)..."
  sleep 5
done
