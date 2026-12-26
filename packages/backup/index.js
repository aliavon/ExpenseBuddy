const cron = require('node-cron');
const BackupService = require('./src/BackupService');
const { getConfig } = require('./src/config');

let config;
try {
  config = getConfig();
} catch (error) {
  // A worker without a valid configuration must stop, not run and fail silently.
  console.error(error.message);
  process.exit(1);
}

const backupService = new BackupService({ config });

async function runBackup(trigger) {
  console.log(`Start backup script (${trigger})`);
  const result = await backupService.start();
  console.log(`End backup script: ${result.status}${result.reason ? ` (${result.reason})` : ''}`);
}

runBackup('startup');
cron.schedule(config.schedule, () => runBackup('schedule'));
