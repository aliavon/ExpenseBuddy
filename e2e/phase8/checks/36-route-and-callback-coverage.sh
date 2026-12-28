#!/bin/sh
# Prints the coverage listing of the internal Telegram routes, the services and the bot, and
# fails when a route handler, a service or the bot's callback code is left largely unexercised.
set -e
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"

echo "== server: internal routes, bot service and the three services =="
cd "$ROOT/packages/server"
npx --yes yarn@1.22.22 jest src/telegram src/services \
  --coverage --coverageReporters=text \
  --collectCoverageFrom="src/telegram/**/*.js" \
  --collectCoverageFrom="src/services/**/*.js" \
  --collectCoverageFrom="!**/__tests__/**" \
  --coverageThreshold='{"src/telegram/internalHandler.js":{"lines":85,"functions":90},"src/telegram/botService.js":{"lines":90,"functions":100},"src/services/shoppingListService.js":{"lines":90,"functions":100},"src/services/inventoryService.js":{"lines":90,"functions":100},"src/services/purchaseService.js":{"lines":90,"functions":100}}'

echo "== telegram-bot: bot.js, callbacks and the API client =="
cd "$ROOT/packages/telegram-bot"
node --test --experimental-test-coverage --test-coverage-lines=90 "src/__tests__/**/*.test.js"
