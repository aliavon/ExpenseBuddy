const { selectBackupsToDelete } = require('./retention');

// Files this service uploaded are named <sha256 hex>.json; anything else in the folder
// belongs to somebody else and is never touched.
const BACKUP_NAME = /^[0-9a-f]{64}\.json$/;

// Applies the retention policy to the Drive folder. Resolves
// { candidates, trashed, failed } and never throws for a single file that cannot be trashed.
async function pruneBackups({ googleDriveManager, drive, folderId, now = new Date(), dryRun = false }) {
  const all = await googleDriveManager.listBackups(drive, folderId);
  const backups = all.filter((file) => BACKUP_NAME.test(file.name));
  const candidates = selectBackupsToDelete(backups, now);

  const trashed = [];
  const failed = [];
  if (!dryRun) {
    for (const file of candidates) {
      try {
        await googleDriveManager.trashBackup(drive, file.id);
        trashed.push(file);
      } catch (error) {
        failed.push({ file, error: error.message });
      }
    }
  }
  return { candidates, trashed, failed };
}

module.exports = { pruneBackups, BACKUP_NAME };
