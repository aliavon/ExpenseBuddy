const fs = require("fs");
const os = require('os');
const path = require('path');
const crypto = require('crypto');

class FileManager {
  constructor({ tempDir = os.tmpdir() } = {}) {
    this.tempDir = tempDir;
  }

  getJsonHash(data) {
    const hash = crypto.createHash('sha256');
    hash.update(data);
    return hash.digest('hex');
  }

  // Each call gets its own file, so overlapping runs never write the same path.
  // cleanup() is safe to call when the file is already gone.
  async createBackupFile(backupData) {
    const fileName = `backup-${crypto.randomBytes(8).toString('hex')}.tmp`;
    const filePath = path.join(this.tempDir, fileName);

    fs.writeFileSync(filePath, backupData);
    console.log('Database export completed to tmp file!');

    return {
      filePath,
      cleanup: () => {
        fs.rmSync(filePath, { force: true });
        console.log("Local backup file removed.");
      }
    };
  }
}

module.exports = FileManager;
