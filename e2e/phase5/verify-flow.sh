#!/bin/sh
# Replays the Phase 5 browser scenario on a running dev stack, then checks the
# database directly: the last two LIST_CHECKOUT movements are +N and -N and the
# stock is back at 2.
#
# Prerequisites: the stack from docker-compose.dev.yml is up (client :3000,
# server :8000, MongoDB container $MONGO_CONTAINER) and seed-demo.js has run
# once inside the server container (a verified owner, a family, the item Milk),
# then Milk gets stock 2 L with min threshold 5 (see docs/phase5-demo.md).
# playwright-cli writes its traces under $EVIDENCE_DIR.
# pwd -W gives a Windows path under Git Bash, which playwright-cli needs; plain pwd elsewhere
SCRIPT_DIR=$(cd "$(dirname "$0")" && { pwd -W 2>/dev/null || pwd; }) || exit 2
MONGO_CONTAINER=${MONGO_CONTAINER:-p5-mongo}
EVIDENCE_DIR=${EVIDENCE_DIR:-$(mktemp -d)}
cd "$EVIDENCE_DIR" || exit 2

playwright-cli open >/dev/null
rc=0
playwright-cli --raw run-code --filename="$SCRIPT_DIR/check-off-flow.js" || rc=$?
playwright-cli close >/dev/null
[ "$rc" -eq 0 ] || exit "$rc"

docker exec "$MONGO_CONTAINER" mongo server --quiet --eval "
var s = db.inventorystocks.findOne({});
var d = db.inventorymovements.find({reason: 'LIST_CHECKOUT'}).sort({_id: 1}).toArray().map(function (x) { return x.delta; });
print(JSON.stringify({stock: s.currentQuantity, lastCheckoutDeltas: d.slice(-2)}));
quit(s.currentQuantity === 2 && d.length >= 2 && d[d.length - 2] === -d[d.length - 1] && d[d.length - 1] < 0 ? 0 : 1);
"
