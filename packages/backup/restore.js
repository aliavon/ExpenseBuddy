const path = require('path');
const GoogleDriveManager = require('./src/GoogleDriveManager');
const DatabaseManager = require('./src/DatabaseManager');
const { getConfig } = require('./src/config');
const { restoreBackup } = require('./src/restoreService');

const USAGE = [
  'Usage: node restore.js <backup-file-name> [--yes] [--dry-run]',
  '       node restore.js --from-file <path> [--yes] [--dry-run]',
  '',
  '  --dry-run   show what the backup contains and change nothing',
  '  --yes       confirm: write a safety dump, then replace ALL collections',
  '  --from-file restore a local file (for example a safety dump) instead of Drive',
].join('\n');

function parseArgs(argv) {
  const options = { confirm: false, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--yes') options.confirm = true;
    else if (arg === '--dry-run') options.dryRun = true;
    else if (arg === '--from-file') options.localFile = argv[++i];
    else if (arg.startsWith('--')) return { error: `Unknown option ${arg}` };
    else options.fileName = arg;
  }
  if (!options.fileName && !options.localFile) {
    return { error: 'A backup file name or --from-file <path> is required' };
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.error) {
    console.error(options.error);
    console.error(USAGE);
    return 1;
  }

  try {
    const config = getConfig();
    const result = await restoreBackup({
      ...options,
      config,
      googleDriveManager: new GoogleDriveManager(config),
      databaseManager: new DatabaseManager({
        mongoUri: config.mongoUri,
        databaseName: config.databaseName,
      }),
      safetyDumpDir:
        process.env.BACKUP_SAFETY_DUMP_DIR || path.join(__dirname, 'safety-dumps'),
    });
    if (result.status === 'restored') console.log('Restore completed successfully!');
    return result.status === 'needs-confirmation' ? 1 : 0;
  } catch (error) {
    console.error('Error:', error.message);
    return 1;
  }
}

main().then((code) => {
  process.exitCode = code;
});
