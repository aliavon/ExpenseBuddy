const fs = require("fs");
const { google } = require("googleapis");

const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';

// Drive query strings treat backslash and single quote as special inside '...'.
function escapeQueryValue(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

class GoogleDriveManager {
  // `drive` injects a ready client (tests, demo); otherwise connect() authenticates.
  constructor({ credentialsPath = './credentials.json', drive } = {}) {
    this.SCOPES = ["https://www.googleapis.com/auth/drive.file"];
    this.credentialsPath = credentialsPath;
    this.drive = drive;
  }

  async authenticate() {
    const auth = new google.auth.GoogleAuth({
      keyFile: this.credentialsPath,
      scopes: this.SCOPES,
    });

    return auth.getClient();
  }

  // The one Drive bootstrap every entry point uses. Rejects when the folder is
  // missing, so callers never carry an undefined folder id into a query.
  async connect({ driveFolder, driveFolderId } = {}) {
    const drive =
      this.drive || google.drive({ version: "v3", auth: await this.authenticate() });

    if (driveFolderId) {
      return { drive, folderId: driveFolderId };
    }

    const folderId = await this.getFolderId(drive, driveFolder);
    if (!folderId) {
      throw new Error(`Backups folder "${driveFolder}" not found in Google Drive`);
    }
    return { drive, folderId };
  }

  async getFolderId(drive, folderName) {
    const response = await drive.files.list({
      q:
        `name = '${escapeQueryValue(folderName)}'` +
        ` and mimeType = '${FOLDER_MIME_TYPE}' and trashed = false`,
    });
    return response.data.files[0]?.id;
  }

  async getFileData(drive, fileName, folderId) {
    const folderPrefix = folderId
      ? `'${escapeQueryValue(folderId)}' in parents and `
      : '';
    const response = await drive.files.list({
      q: `${folderPrefix}name = '${escapeQueryValue(fileName)}' and trashed = false`,
    });
    return response.data.files[0];
  }

  async uploadToGoogleDrive(drive, filePath, fileHashName, folderId) {
    const fileMetadata = {
      name: fileHashName,
      parents: [folderId],
    };
    const body = fs.createReadStream(filePath);
    const media = {
      mimeType: "application/octet-stream",
      body,
    };

    try {
      const response = await drive.files.create({
        resource: fileMetadata,
        media: media,
        fields: "id",
      });
      console.log("File uploaded successfully! File ID:", response.data.id);
      return response.data.id;
    } finally {
      // A create() that fails before reading leaves the stream open; the caller then
      // deletes the file and the stream's late open error would crash the process.
      body.destroy();
      if (!body.closed) {
        await new Promise((resolve) => body.once('close', resolve));
      }
    }
  }

  // Follows nextPageToken: the API returns at most one page (up to 1000 files) per call,
  // and a backup every few minutes passes that quickly.
  async listBackups(drive, folderId) {
    const backups = [];
    let pageToken;
    do {
      const response = await drive.files.list({
        q: `'${escapeQueryValue(folderId)}' in parents and trashed = false`,
        fields: 'nextPageToken, files(id, name, createdTime, size)',
        orderBy: 'createdTime desc',
        pageSize: 1000,
        pageToken,
      });
      backups.push(...(response.data.files || []));
      pageToken = response.data.nextPageToken;
    } while (pageToken);
    return backups;
  }

  // Moves the file to the Drive trash, where it stays recoverable; nothing is deleted for good.
  async trashBackup(drive, fileId) {
    await drive.files.update({ fileId, requestBody: { trashed: true } });
  }

  async downloadFile(drive, fileId, outputPath) {
    return new Promise((resolve, reject) => {
      const writeStream = fs.createWriteStream(outputPath);
      let hasError = false;

      const handleError = (err) => {
        if (hasError) return;
        hasError = true;
        writeStream.destroy();
        reject(err);
      };

      drive.files.get({ fileId, alt: 'media' }, { responseType: 'stream' })
        .then((response) => {
          response.data
            .on('error', handleError)
            .pipe(writeStream);
        })
        .catch(handleError);

      writeStream.on('error', handleError);
      writeStream.on('finish', () => {
        if (!hasError) {
          resolve(outputPath);
        }
      });
    });
  }
}

module.exports = GoogleDriveManager;
module.exports.escapeQueryValue = escapeQueryValue;
