#!/bin/sh
# Replays the Phase 7 backup, retention and restore flow on the compose MongoDB
# replica set (the `mongo` service of the dev stack, started as its own compose project with
# throwaway credentials). The flow works only in the scratch database server_backup_demo, with
# an in-memory Google Drive.
#
# Prerequisites: Docker with compose v2, node, `yarn install` done in packages/backup, and no
# other stack running: the containers have fixed names and host port 27017 must be free.
set -e
SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$SCRIPT_DIR/../.." && pwd)
PROJECT=${PHASE7_COMPOSE_PROJECT:-bkp7demo}

# Only the mongo service is started; the other variables just have to be parseable. The dev
# override publishes the port on the loopback interface, which the flow needs.
export DATABASE_PORT=27017 APP_SERVER_PORT=8000 APP_CLIENT_PORT=3000
export MONGO_ROOT_USER=root MONGO_ROOT_PASSWORD=demo-root-password
export MONGO_APP_USER=app MONGO_APP_PASSWORD=demo-app-password MONGO_KEYFILE_SECRET=demokeyfilesecret0123456789
# compose validates every service, so the one-service start still needs the required variables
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

# The replica set member name is only resolvable inside the compose network.
# the scratch database lives outside the application user's database, so the flow uses the root user
export MONGO_URI="mongodb://$MONGO_ROOT_USER:$MONGO_ROOT_PASSWORD@127.0.0.1:27017/server_backup_demo?directConnection=true&authSource=admin"
(cd "$SCRIPT_DIR" && node run-flow.js)
