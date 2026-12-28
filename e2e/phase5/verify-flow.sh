#!/bin/sh
# Replays the Phase 5 browser scenario on a running dev stack, then checks the
# database directly: the last two LIST_CHECKOUT movements are +N and -N and the
# stock is back at 2.
#
# Prerequisites: the dev stack is up (docker compose -f docker-compose.yml -f docker-compose.dev.yml) (nginx proxy :8080 in front of the client and
# server :8000, MongoDB container $MONGO_CONTAINER) and seed-demo.js has run
# once inside the server container (a verified owner, a family, the item Milk),
# then Milk gets stock 2 L with min threshold 5 (see docs/phase5-demo.md).
SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd) || exit 2
MONGO_CONTAINER=${MONGO_CONTAINER:-p5-mongo}
# The browser runs as a child of this script, not inside a playwright-cli daemon,
# so a wrapping tool can see its processes and network use.
(cd "$SCRIPT_DIR" && node run-flow.js) || exit $?

# The database requires authentication: pass MONGO_APP_USER and MONGO_APP_PASSWORD from .env.
AUTH_ARGS=""
if [ -n "$MONGO_APP_USER" ]; then
  AUTH_ARGS="-u $MONGO_APP_USER -p $MONGO_APP_PASSWORD --authenticationDatabase server"
fi
docker exec "$MONGO_CONTAINER" mongo server $AUTH_ARGS --quiet --eval "
var s = db.inventorystocks.findOne({});
var d = db.inventorymovements.find({reason: 'LIST_CHECKOUT'}).sort({_id: 1}).toArray().map(function (x) { return x.delta; });
print(JSON.stringify({stock: s.currentQuantity, lastCheckoutDeltas: d.slice(-2)}));
quit(s.currentQuantity === 2 && d.length >= 2 && d[d.length - 2] === -d[d.length - 1] && d[d.length - 1] < 0 ? 0 : 1);
"
