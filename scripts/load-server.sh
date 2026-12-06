#!/bin/zsh
# A throwaway production server on :3100 pointed at the LOAD database (never the demo DB),
# with every outbound integration switched off: no iMessage, no LLM, no Composio, no R2, no
# Realtime broadcast. Load users all have +1555 numbers, which are never texted anyway.
#   scripts/load-server.sh build    # build into web/.next-load (doesn't touch .next / .next-prod)
#   scripts/load-server.sh start    # next start -p 3100 (Ctrl-C / kill to stop)
# Empty values below win over web/.env.local (Next never overrides a variable that is set).
cd "$(dirname "$0")/../web" || exit 1
export NEXT_DIST_DIR=${LOAD_DIST_DIR:-.next-load}
export DATABASE_URL=${LOAD_DATABASE_URL:-postgres://postgres:postgres@localhost:54329/viberater_load}
export IMESSAGE_ENABLED=0 OPENROUTER_API_KEY= ANTHROPIC_API_KEY= COMPOSIO_API_KEY= \
  R2_ACCOUNT_ID= R2_BUCKET= R2_ACCESS_KEY_ID= R2_SECRET_ACCESS_KEY= \
  NEXT_PUBLIC_SUPABASE_URL= SUPABASE_SERVICE_ROLE_KEY= TWILIO_ACCOUNT_SID= TWILIO_AUTH_TOKEN= TWILIO_PHONE_NUMBER= \
  CLOUD_DATABASE_URL= STAN_CREATOR= EXPO_URL= \
  HASH_PEPPER=load-pepper CREATOR_KEY=loadkey STAN_WEBHOOK_SECRET=loadstan PUBLIC_URL=http://localhost:3100
case "$1" in
  build) exec npx next build --turbopack ;;
  start) exec npx next start -p 3100 ;;
  *) echo "usage: $0 build|start"; exit 1 ;;
esac
