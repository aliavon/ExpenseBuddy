#!/bin/sh
# Runs the Phase 8 performance baseline on the compose MongoDB replica set: starts the `mongo` service
# of the dev stack as its own compose project with throwaway credentials, seeds the scratch database
# server_perf_demo and prints p50/p95 timings and the explain summaries (see run-perf.js).
#
# Prerequisites: Docker with compose v2, node 18+, `yarn install` done in packages/server, and no other
# stack running: the containers have fixed names and host port 27017 must be free.
# Env: PERF_RUNS (default 20), PERF_SCALE (default 1).
set -e
SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$SCRIPT_DIR/../../.." && pwd)
PROJECT=${PHASE8_PERF_COMPOSE_PROJECT:-perf8demo}

export DATABASE_PORT=27017 APP_SERVER_PORT=8000 APP_CLIENT_PORT=3000
export MONGO_ROOT_USER=root MONGO_ROOT_PASSWORD=demo-root-password
export MONGO_APP_USER=app MONGO_APP_PASSWORD=demo-app-password MONGO_KEYFILE_SECRET=demokeyfilesecret0123456789
export REDIS_PASSWORD=demo-redis-password
COMPOSE="docker compose -p $PROJECT -f docker-compose.yml -f docker-compose.dev.yml"

cleanup() {
  (cd "$ROOT" && $COMPOSE down -v >/dev/null 2>&1) || true
}
trap cleanup EXIT

(cd "$ROOT" && $COMPOSE up -d --wait mongo >/dev/null 2>&1) || {
  echo "Could not start the compose mongo service (is host port 27017 free?)" >&2
  exit 2
}

# the scratch database lives outside the application user's database, so the run uses the root user
export MONGO_URI="mongodb://$MONGO_ROOT_USER:$MONGO_ROOT_PASSWORD@127.0.0.1:27017/server_perf_demo?directConnection=true&authSource=admin"
node "$SCRIPT_DIR/run-perf.js"
