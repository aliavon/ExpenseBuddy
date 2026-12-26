const cron = require('node-cron');

const DEFAULT_SCHEDULE = '*/5 * * * *';
const DEFAULT_FOLDER = 'backups';
const DEFAULT_CREDENTIALS_PATH = './credentials.json';
const KEY_HEX_LENGTH = 64;

// A multi-host replica set URI (host1,host2) is not parseable by the WHATWG URL class.
function databaseNameFromUri(uri) {
  const withoutScheme = uri.replace(/^mongodb(\+srv)?:\/\//, '');
  const slash = withoutScheme.indexOf('/');
  if (slash === -1) return '';
  return withoutScheme.slice(slash + 1).split('?')[0];
}

// The Drive settings alone, for scripts that never touch MongoDB (list-backups).
function getDriveConfig(env = process.env) {
  return {
    driveFolder: env.BACKUP_DRIVE_FOLDER || DEFAULT_FOLDER,
    driveFolderId: env.BACKUP_DRIVE_FOLDER_ID || null,
    credentialsPath: env.GOOGLE_CREDENTIALS_PATH || DEFAULT_CREDENTIALS_PATH,
  };
}

function getConfig(env = process.env) {
  const problems = [];

  const mongoUri = env.MONGO_URI;
  let databaseName = '';
  if (!mongoUri) {
    problems.push('MONGO_URI is required');
  } else if (!/^mongodb(\+srv)?:\/\//.test(mongoUri)) {
    problems.push('MONGO_URI must start with mongodb:// or mongodb+srv://');
  } else {
    databaseName = databaseNameFromUri(mongoUri);
    if (!databaseName) problems.push('MONGO_URI must name a database in its path');
  }

  const encryptionKey = env.BACKUP_ENCRYPTION_KEY;
  if (!encryptionKey) {
    problems.push('BACKUP_ENCRYPTION_KEY is required');
  } else if (
    encryptionKey.length !== KEY_HEX_LENGTH ||
    !/^[0-9a-fA-F]+$/.test(encryptionKey)
  ) {
    problems.push(
      `BACKUP_ENCRYPTION_KEY must be ${KEY_HEX_LENGTH} hex characters (32 bytes)`
    );
  }

  const retention = env.BACKUP_RETENTION || 'on';
  if (retention !== 'on' && retention !== 'off') {
    problems.push(`BACKUP_RETENTION must be "on" or "off", got: ${retention}`);
  }

  const schedule = env.BACKUP_SCHEDULE || DEFAULT_SCHEDULE;
  if (!cron.validate(schedule)) {
    problems.push(`BACKUP_SCHEDULE is not a valid cron expression: ${schedule}`);
  }

  if (problems.length > 0) {
    throw new Error(`Invalid backup configuration:\n- ${problems.join('\n- ')}`);
  }

  return {
    mongoUri,
    databaseName,
    schedule,
    encryptionKey,
    retentionEnabled: retention === 'on',
    ...getDriveConfig(env),
  };
}

module.exports = { getConfig, getDriveConfig, DEFAULT_SCHEDULE };
