const DatabaseManager = require('./DatabaseManager');
const FileManager = require('./FileManager');
const GoogleDriveManager = require('./GoogleDriveManager');
const { encrypt } = require('./crypto');
const { getConfig } = require('./config');
const { pruneBackups } = require('./pruneService');

class BackupService {
  // Collaborators are injectable so tests and the demo can run without Mongo or Drive.
  constructor({ config = getConfig(), databaseManager, fileManager, googleDriveManager, now = () => new Date() } = {}) {
    this.config = config;
    this.now = now;
    this.databaseManager =
      databaseManager ||
      new DatabaseManager({ mongoUri: config.mongoUri, databaseName: config.databaseName });
    this.fileManager = fileManager || new FileManager();
    this.googleDriveManager = googleDriveManager || new GoogleDriveManager(config);
    this.running = false;
  }

  // Never throws: resolves { status: 'uploaded' | 'skipped' | 'failed', name?, reason?, error?,
  // pruned?, pruneError? }. Pruning old backups runs only after an upload and never turns a
  // successful upload into a failure.
  // The Drive file name is the SHA-256 of the plaintext payload, so an unchanged
  // database maps to an existing name and nothing is uploaded.
  async start() {
    if (this.running) {
      console.log('Previous backup run is still in progress, skipping this tick.');
      return { status: 'skipped', reason: 'previous run still in progress' };
    }
    this.running = true;

    try {
      const data = await this.databaseManager.getMongoData();
      const name = this.fileManager.getJsonHash(data) + '.json';
      const { drive, folderId } = await this.googleDriveManager.connect(this.config);

      const existing = await this.googleDriveManager.getFileData(drive, name, folderId);
      if (existing) {
        console.log(`Checksum ${name.slice(0, -5)} already exists. No backup is needed!`);
        return { status: 'skipped', reason: 'unchanged', name };
      }

      const encrypted = encrypt(data, this.config.encryptionKey);
      const { filePath, cleanup } = await this.fileManager.createBackupFile(encrypted);
      try {
        await this.googleDriveManager.uploadToGoogleDrive(drive, filePath, name, folderId);
      } finally {
        cleanup();
      }
      return { status: 'uploaded', name, ...(await this.prune(drive, folderId)) };
    } catch (error) {
      console.error("Backup failed:", error.message);
      return { status: 'failed', error: error.message };
    } finally {
      this.running = false;
    }
  }

  async prune(drive, folderId) {
    if (this.config.retentionEnabled === false) return {};
    try {
      const { trashed, failed } = await pruneBackups({
        googleDriveManager: this.googleDriveManager,
        drive,
        folderId,
        now: this.now(),
      });
      console.log(`Retention: ${trashed.length} old backup(s) moved to the Drive trash.`);
      if (failed.length > 0) {
        return {
          pruned: trashed.length,
          pruneError: `${failed.length} file(s) could not be trashed: ${failed[0].error}`,
        };
      }
      return { pruned: trashed.length };
    } catch (error) {
      console.error('Retention failed:', error.message);
      return { pruneError: error.message };
    }
  }
}

module.exports = BackupService;
