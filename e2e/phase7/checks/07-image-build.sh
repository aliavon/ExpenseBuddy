set -e
export DATABASE_PORT=27017 APP_SERVER_PORT=8000 APP_CLIENT_PORT=3000
cleanup() { rm -f packages/backup/credentials.json packages/backup/secrets/credentials.json; rmdir packages/backup/secrets 2>/dev/null || true; }
trap cleanup EXIT
mkdir -p packages/backup/secrets
echo dummy > packages/backup/credentials.json
echo dummy > packages/backup/secrets/credentials.json
docker compose build expense-buddy-backup
docker build -q -t bkp7-07-check packages/backup
docker run --rm --entrypoint sh bkp7-07-check -c 'test ! -e credentials.json && test ! -e secrets && node -v'
