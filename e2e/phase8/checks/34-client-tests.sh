#!/bin/sh
# One jest configuration under packages/client, and the client suite passes with it.
set -e
cd "$(dirname "$0")/../../../packages/client"
COUNT=$(git ls-files . | grep -c "jest.config" || true)
[ "$COUNT" -eq 1 ] || { echo "expected one jest config under packages/client, found $COUNT"; exit 1; }
npx --yes yarn@1.22.22 test
