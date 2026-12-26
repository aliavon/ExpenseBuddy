#!/bin/sh
# Replays the Phase 7 backup, retention and restore flow on the compose MongoDB
# replica set (the `mongo` service of docker-compose.yml, started as its own compose
# project so a running dev stack is untouched). The flow works only in the scratch
# database server_backup_demo, with an in-memory Google Drive.
#
# Prerequisites: Docker with compose v2, node, `yarn install` done in packages/backup,
# and nothing else bound to host port 27017.
set -e
SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$SCRIPT_DIR/../.." && pwd)
PROJECT=${PHASE7_COMPOSE_PROJECT:-bkp7demo}

# Only the mongo service is started; the other variables just have to be parseable.
export DATABASE_PORT=27017 APP_SERVER_PORT=8000 APP_CLIENT_PORT=3000

cleanup() {
  (cd "$ROOT" && docker compose -p "$PROJECT" down -v >/dev/null 2>&1) || true
}
trap cleanup EXIT

(cd "$ROOT" && docker compose -p "$PROJECT" up -d --wait mongo >/dev/null 2>&1) || {
  echo "Could not start the compose mongo service (is host port 27017 free?)" >&2
  exit 2
}

# The replica set member name is only resolvable inside the compose network.
export MONGO_URI="mongodb://127.0.0.1:27017/server_backup_demo?directConnection=true"
(cd "$SCRIPT_DIR" && node run-flow.js)
