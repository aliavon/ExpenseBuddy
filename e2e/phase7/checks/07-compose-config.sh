set -e
export DATABASE_PORT=27017 APP_SERVER_PORT=8000 APP_CLIENT_PORT=3000 BACKUP_ENCRYPTION_KEY=$(printf 'a%.0s' $(seq 64))
for f in "-f docker-compose.yml" "-f docker-compose.yml -f docker-compose.dev.yml"; do
  out=$(docker compose $f config 2>/dev/null)
  for needle in "BACKUP_ENCRYPTION_KEY:" "BACKUP_SCHEDULE:" "BACKUP_DRIVE_FOLDER:" "BACKUP_DRIVE_FOLDER_ID:" "GOOGLE_CREDENTIALS_PATH: /run/secrets/backup/credentials.json" "target: /run/secrets/backup" "read_only: true"; do
    echo "$out" | grep -q "$needle" || { echo "MISSING in $f: $needle"; exit 1; }
  done
  echo "$f resolves with the credentials mount and BACKUP_* variables"
done
