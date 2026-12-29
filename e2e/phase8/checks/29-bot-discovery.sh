# The bot's test script must pick up a new file in src/__tests__ without anyone listing it.
set -e
cd packages/telegram-bot
PROBE=src/__tests__/zz-discovery-probe.test.js
trap 'rm -f "$PROBE"' EXIT
cat > "$PROBE" <<'JS'
const test = require("node:test");
test("discovery probe runs", () => {});
JS
out=$(yarn test 2>&1)
echo "$out" | grep -q "discovery probe runs" || { echo "FAIL: the new test file was not run"; exit 1; }
echo "yarn test ran the new file in src/__tests__ with no list to edit"
