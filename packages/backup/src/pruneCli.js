const { pruneBackups } = require('./pruneService');

const USAGE = 'Usage: node prune.js [--dry-run]';

// Command logic of prune.js, with the Drive manager injected. Resolves the exit code.
async function runPrune({ argv, googleDriveManager, driveConfig, now, log = console.log, logError = console.error }) {
  const unknown = argv.filter((arg) => arg !== '--dry-run');
  if (unknown.length > 0) {
    logError(`Unknown argument ${unknown[0]}\n${USAGE}`);
    return 1;
  }
  const dryRun = argv.includes('--dry-run');

  try {
    const { drive, folderId } = await googleDriveManager.connect(driveConfig);
    const { candidates, trashed, failed } = await pruneBackups({
      googleDriveManager,
      drive,
      folderId,
      now,
      dryRun,
    });

    for (const file of candidates) {
      log(`${dryRun ? 'would trash' : 'trash'}  ${file.createdTime}  ${file.name}`);
    }
    if (dryRun) {
      log(`Dry run: ${candidates.length} backup(s) would be moved to the Drive trash.`);
      return 0;
    }
    log(`${trashed.length} backup(s) moved to the Drive trash.`);
    for (const { file, error } of failed) {
      logError(`Could not trash ${file.name}: ${error}`);
    }
    return failed.length > 0 ? 1 : 0;
  } catch (error) {
    logError('Error:', error.message);
    return 1;
  }
}

module.exports = { runPrune };
