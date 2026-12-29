#!/bin/sh
# The server and the Telegram bot test suites both pass.
set -e
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$ROOT/packages/server" && npx --yes yarn@1.22.22 test
cd "$ROOT/packages/telegram-bot" && npx --yes yarn@1.22.22 test
