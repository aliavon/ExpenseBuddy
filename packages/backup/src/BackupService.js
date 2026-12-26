const DatabaseManager = require('./DatabaseManager');
const FileManager = require('./FileManager');
const GoogleDriveManager = require('./GoogleDriveManager');
const { encrypt } = require('./crypto');
const { getConfig } = require('./config');

class BackupService {
  // Collaborators are injectable so tests and the demo can run without Mongo or Drive.
  constructor({ config = getConfig(), databaseManager, fileManager, googleDriveManager } = {}) {
    this.config = config;
    this.databaseManager =
      databaseManager ||
      new DatabaseManager({ mongoUri: config.mongoUri, databaseName: config.databaseName });
    this.fileManager = fileManager || new FileManager();
    this.googleDriveManager = googleDriveManager || new GoogleDriveManager(config);
    this.running = false;
  }

  // Never throws: resolves { status: 'uploaded' | 'skipped' | 'failed', name?, reason?, error? }.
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
      return { status: 'uploaded', name };
    } catch (error) {
      console.error("Backup failed:", error.message);
      return { status: 'failed', error: error.message };
    } finally {
      this.running = false;
    }
  }
}

module.exports = BackupService;
