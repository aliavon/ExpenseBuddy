#!/bin/sh
# Runs the coverage command of every package and keeps each report in $COVERAGE_OUT
# (default: a temporary folder) for docs/test-coverage.md.
set -e
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
OUT="${COVERAGE_OUT:-${TMPDIR:-/tmp}/expensebuddy-coverage}"
mkdir -p "$OUT"
for PKG in telegram-bot backup client server; do
  echo "== $PKG: yarn test:coverage"
  (cd "$ROOT/packages/$PKG" && npx --yes yarn@1.22.22 test:coverage) > "$OUT/$PKG.txt" 2>&1 || { tail -40 "$OUT/$PKG.txt"; echo "coverage failed in $PKG"; exit 1; }
  echo "   report: $OUT/$PKG.txt"
done
