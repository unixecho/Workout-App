#!/usr/bin/env bash
# One part of the daily run, tried a second time if it fails.
#   qa/daily.sh basics|website|friends|app
# Everything but "basics" uses the throwaway Supabase of qa/stack.sh.
set -uo pipefail
cd "$(dirname "$0")/.."
twice() { local name=$1; shift; "$@" && return 0; echo "::warning::$name failed, trying once more"; sleep 5; "$@"; }
if [ "$1" = basics ]; then
  bad=0
  twice types npm run typecheck || bad=1
  twice lint npm run lint || bad=1
  twice unit npm test || bad=1
  twice security npm run test:security || bad=1
  twice packages npm audit --omit=dev --audit-level=high || bad=1
  exit $bad
fi
set -e
qa/stack.sh up
set -a; . /tmp/repup-stack/env; set +a
npm run build
if [ "$1" = app ]; then APP_API_URL=http://127.0.0.1:3100 APP_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL npm run app; fi
npm start -- -p 3100 > /tmp/site.log 2>&1 &
for _ in $(seq 60); do curl -sf http://127.0.0.1:3100/api/health >/dev/null && break; sleep 0.5; done
curl -sf http://127.0.0.1:3100/api/health || { echo "the test site is not healthy"; tail -30 /tmp/site.log; exit 1; }
case "$1" in
  website) twice website node tests/e2e/run.mjs;;
  friends) BASE_URL=http://127.0.0.1:3100 RETRY_WAIT=3 npm run test:live; twice friends node tests/e2e/friends.mjs;;
  app) twice app node tests/e2e/app.mjs;;
  *) echo "unknown part"; exit 2;;
esac
