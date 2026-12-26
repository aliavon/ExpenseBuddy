const GoogleDriveManager = require('./src/GoogleDriveManager');
const { getDriveConfig } = require('./src/config');
const { runPrune } = require('./src/pruneCli');

const driveConfig = getDriveConfig();

runPrune({
  argv: process.argv.slice(2),
  googleDriveManager: new GoogleDriveManager(driveConfig),
  driveConfig,
}).then((code) => {
  process.exitCode = code;
});
