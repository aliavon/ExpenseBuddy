#!/bin/sh
# Measures the gzipped JavaScript of a cold /login load against the recorded "before" value and checks
# that docs/performance.md lists both numbers. Needs `yarn build` in packages/client first.
set -e
BEFORE=620303
OUT=$(FLOW=bundle node e2e/phase8/run-flow.js 2>&1)
echo "$OUT" | grep -E "INITIAL_JS|PASS|FAIL"
AFTER=$(echo "$OUT" | sed -n 's/^INITIAL_JS_GZIP=//p')
[ -n "$AFTER" ] || { echo "no measurement"; exit 1; }
[ "$AFTER" -lt "$BEFORE" ] || { echo "after $AFTER is not smaller than before $BEFORE"; exit 1; }
grep -q "620,303" docs/performance.md || { echo "docs lack the before value"; exit 1; }
AFTER_FMT=$(echo "$AFTER" | sed ':a;s/\B[0-9]\{3\}\>/,&/;ta')
grep -q "$AFTER_FMT" docs/performance.md || { echo "docs lack the after value $AFTER_FMT"; exit 1; }
echo "ok: gzipped initial JS $BEFORE -> $AFTER"
