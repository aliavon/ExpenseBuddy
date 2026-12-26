const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { decrypt, encrypt, isEncrypted } = require('./crypto');
const { parseBackupPayload, validateBackupPayload, summarizeBackup } = require('./DatabaseManager');

function describe(summary) {
  return Object.entries(summary)
    .map(([name, count]) => `  ${name}: ${count} documents`)
    .join('\n');
}

// Reads the backup bytes from Drive (by file name) or from a local file.
async function loadBackupBytes({ googleDriveManager, config, fileName, localFile, tempDir, log }) {
  if (localFile) {
    return fs.readFileSync(localFile);
  }

  const { drive, folderId } = await googleDriveManager.connect(config);
  const fileData = await googleDriveManager.getFileData(drive, fileName, folderId);
  if (!fileData) {
    throw new Error(
      `Backup file "${fileName}" not found. Use "node list-backups.js" to see available backups.`
    );
  }

  log(`Found backup: ${fileData.name}`);
  const tempPath = path.join(tempDir, `restore-${crypto.randomBytes(8).toString('hex')}.tmp`);
  try {
    await googleDriveManager.downloadFile(drive, fileData.id, tempPath);
    const bytes = fs.readFileSync(tempPath);
    if (bytes.length === 0) {
      throw new Error('Downloaded backup file is empty');
    }
    return bytes;
  } finally {
    fs.rmSync(tempPath, { force: true });
  }
}

// Restore flow. Resolves { status: 'dry-run' | 'needs-confirmation' | 'restored', summary,
// safetyDump? } and throws on any failure; the CLI maps that to exit codes.
// The database is untouched until the payload is decrypted, parsed and validated,
// and (with confirm) until the safety dump of the current data is on disk.
async function restoreBackup({
  googleDriveManager,
  databaseManager,
  config,
  fileName,
  localFile,
  confirm = false,
  dryRun = false,
  safetyDumpDir = path.join(process.cwd(), 'safety-dumps'),
  tempDir = os.tmpdir(),
  log = console.log,
}) {
  const bytes = await loadBackupBytes({ googleDriveManager, config, fileName, localFile, tempDir, log });

  let payload;
  if (isEncrypted(bytes)) {
    payload = decrypt(bytes, config.encryptionKey).toString('utf8');
  } else {
    log('Backup is not encrypted (legacy plaintext backup).');
    payload = bytes.toString('utf8');
  }

  const data = parseBackupPayload(payload);
  validateBackupPayload(data);
  const summary = summarizeBackup(data);

  log(`Backup contents:\n${describe(summary)}`);
  if (dryRun) {
    log('Dry run: the database was not changed.');
    return { status: 'dry-run', summary };
  }
  if (!confirm) {
    log('Restore replaces ALL collections of the database. Run again with --yes to proceed.');
    return { status: 'needs-confirmation', summary };
  }

  const current = await databaseManager.getMongoData({ allowEmpty: true });
  fs.mkdirSync(safetyDumpDir, { recursive: true });
  const safetyDump = path.join(
    safetyDumpDir,
    `safety-${new Date().toISOString().replace(/[:.]/g, '-')}.bak`
  );
  fs.writeFileSync(safetyDump, encrypt(current, config.encryptionKey), { mode: 0o600 });
  log(`Safety dump of the current database written to ${safetyDump}`);

  try {
    await databaseManager.restoreFromBackup(payload);
  } catch (error) {
    const wrapped = new Error(
      `${error.message}. Safety dump with the previous data: ${safetyDump} ` +
        '(restore it with: node restore.js --from-file <path> --yes)'
    );
    wrapped.cause = error;
    wrapped.safetyDump = safetyDump;
    wrapped.replacedCollections = error.replacedCollections;
    throw wrapped;
  }

  return { status: 'restored', summary, safetyDump };
}

module.exports = { restoreBackup };
