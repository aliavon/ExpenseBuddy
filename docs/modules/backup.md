# backup

`packages/backup`: a worker that dumps the MongoDB database to Google Drive on a schedule, encrypted, and the operator tools that list, thin and restore those dumps. Setup, the run sequence and every operator command are in [packages/backup/README.md](../../packages/backup/README.md); the retention rules are in [packages/backup/RETENTION.md](../../packages/backup/RETENTION.md). Production use is in [deployment.md](../deployment.md#backups-and-restore).

## Source layout

| File | Role |
|---|---|
| `index.js` | Starts the cron schedule (`BACKUP_SCHEDULE`, five minutes when empty) and runs one backup per tick; a tick during a running backup is skipped |
| `src/config.js` | Reads and validates the environment; the worker exits at start with a message when `MONGO_URI` or `BACKUP_ENCRYPTION_KEY` is missing or malformed |
| `src/DatabaseManager.js` | Exports every collection as Extended JSON so ObjectId and Date survive; fails on an unreachable database or an export without documents |
| `src/BackupService.js` | One backup: export, hash, skip when a file of that hash exists, encrypt, upload, then prune |
| `src/crypto.js` | AES-256-GCM with the 64-hex-character key `BACKUP_ENCRYPTION_KEY` |
| `src/GoogleDriveManager.js` | Drive access with a service-account key (`secrets/credentials.json`, mounted read-only); one connect step, consistent folder and file queries |
| `src/retention.js` | `selectBackupsToDelete(backups, now)`, a pure tiered policy |
| `src/pruneService.js`, `pruneCli.js` | Moves backups chosen by the policy to the Drive trash; only files named `<64 hex>.json` are considered |
| `src/restoreService.js` | Restore with confirmation, a safety dump of the current database, validation and decryption before anything is deleted |
| `list-backups.js`, `prune.js`, `restore.js` | Operator commands |
| `test-restore.js`, `test-restore-db.js` | Manual smoke scripts against the real Drive |

## Properties worth knowing

- The Drive file name is the SHA-256 of the data, so an unchanged database uploads nothing.
- Retention errors are logged and never fail a backup.
- A restore replaces all collections one by one without a transaction; the error names the safety dump when one fails. The safety dumps are written to `packages/backup/safety-dumps/` on the host.
- Losing `BACKUP_ENCRYPTION_KEY` makes every stored backup unreadable.
- The container connects to MongoDB with the application user and the replica-set URI that Compose builds (`MONGO_URI`).

## Tests

`yarn test` runs `node --test tests/*.test.js` with no database or Drive needed; helpers fake both.
