#!/bin/sh
# Replays the Phase 6 browser scenario on a running dev stack: sign in, switch to Polish from the
# profile, reload (language comes back from the server), visit the main pages at 375, 768 and 1280 px,
# open the navigation drawer on the phone width, switch back to English. Exit code 0 means every
# assertion held; screenshots land in $SHOT_DIR (default e2e/phase6/screenshots).
#
# Prerequisites: the dev stack is up (docker compose -f docker-compose.yml -f docker-compose.dev.yml, nginx proxy :8080) and
# seed-demo.js has run once inside the server container. The default language of that user is en.
SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd) || exit 2
(cd "$SCRIPT_DIR" && node run-flow.js)
