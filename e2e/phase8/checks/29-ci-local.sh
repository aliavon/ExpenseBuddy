# Runs on this machine the commands each CI job runs (see .github/workflows/ci.yml).
set -e
export CI=true
( cd packages/server && yarn install --frozen-lockfile > /dev/null && yarn lint && yarn test )
echo "server job ok"
( cd packages/client && yarn install --frozen-lockfile > /dev/null && yarn lint && yarn test && yarn build > /dev/null )
echo "client job ok"
( cd packages/telegram-bot && yarn install --frozen-lockfile > /dev/null && yarn test )
echo "telegram-bot job ok"
( cd packages/backup && yarn install --frozen-lockfile > /dev/null && yarn test )
echo "backup job ok"
sh e2e/phase8/checks/29-config-checks.sh
echo "compose-and-nginx job ok"
