# Backup service

Dumps the ExpenseBuddy MongoDB database to Google Drive on a schedule, encrypted, and restores it on demand.

## Setup

| Item | Where | Notes |
|---|---|---|
| Service-account key | `packages/backup/secrets/credentials.json` | Mounted read-only into the container, never baked into the image. Ignored by git and docker. |
| `BACKUP_ENCRYPTION_KEY` | `.env` | 64 hex characters: `openssl rand -hex 32`. **If you lose it, every stored backup is unreadable.** |
| `BACKUP_SCHEDULE` | `.env` | Cron expression. Empty means every five minutes. |
| `BACKUP_RETENTION` | `.env` | Empty or `on` thins old backups after each upload, `off` keeps everything. |
| `BACKUP_DRIVE_FOLDER` / `BACKUP_DRIVE_FOLDER_ID` | `.env` | Folder name (default `backups`) or id. The folder must already exist and be shared with the service account. |

The worker exits at startup with a message when `MONGO_URI` or the key is missing or malformed.

## How a run works

1. Export every collection as Extended JSON (ObjectId and Date survive). An unreachable database or an export without documents fails the run, nothing is uploaded.
2. The Drive file is named `<sha256 of the payload>.json`. If a file with that name already exists the data has not changed and nothing is uploaded.
3. Otherwise the payload is encrypted (AES-256-GCM) and uploaded. A tick that fires while the previous run is still going is skipped.
4. After an upload, old backups are thinned by age and moved to the Drive trash, see [RETENTION.md](RETENTION.md). A retention error is logged and never fails the run. Only files named `<64 hex>.json` are considered; anything else in the folder is left alone.

## Operator commands

Run them inside the container: `docker compose exec expense-buddy-backup <command>`.

```
node list-backups.js                        # newest first
node restore.js <file-name> --dry-run       # show what the backup holds, change nothing
node restore.js <file-name> --yes           # replace ALL collections
node restore.js --from-file <path> --yes    # restore a local file, e.g. a safety dump
node prune.js --dry-run                     # list the backups retention would trash
node prune.js                               # trash them now (ignores BACKUP_RETENTION)
```

Without `--yes`, `restore.js` only reports the backup contents and exits with code 1. With `--yes` it first writes an encrypted safety dump of the current database to `safety-dumps/` (mounted to `packages/backup/safety-dumps/` on the host) and aborts if that fails. The payload is decrypted, parsed and validated before anything is deleted. Collections are then replaced one by one with no transaction; if one fails, the error names the safety dump and the collections already replaced.

## Tests

`yarn test` runs the unit tests in `tests/` (node:test, no database or Drive needed). `test-restore.js` and `test-restore-db.js` are manual smoke scripts against the real Drive.
