const test = require('node:test');
const assert = require('node:assert');
const { getConfig } = require('../src/config');

const KEY = 'a'.repeat(64);
const BASE = {
  MONGO_URI: 'mongodb://mongo:27017/server?replicaSet=rs0',
  BACKUP_ENCRYPTION_KEY: KEY,
};

test('applies defaults and derives the database name from the URI', () => {
  const config = getConfig(BASE);
  assert.strictEqual(config.databaseName, 'server');
  assert.strictEqual(config.schedule, '*/5 * * * *');
  assert.strictEqual(config.driveFolder, 'backups');
  assert.strictEqual(config.driveFolderId, null);
  assert.strictEqual(config.credentialsPath, './credentials.json');
  assert.strictEqual(config.encryptionKey, KEY);
});

test('reads the database name from a multi-host URI', () => {
  const config = getConfig({
    ...BASE,
    MONGO_URI: 'mongodb://a:27017,b:27017/prod?replicaSet=rs0',
  });
  assert.strictEqual(config.databaseName, 'prod');
});

test('honours overrides', () => {
  const config = getConfig({
    ...BASE,
    BACKUP_SCHEDULE: '0 * * * *',
    BACKUP_DRIVE_FOLDER: 'my-backups',
    BACKUP_DRIVE_FOLDER_ID: 'abc123',
    GOOGLE_CREDENTIALS_PATH: '/run/creds.json',
  });
  assert.strictEqual(config.schedule, '0 * * * *');
  assert.strictEqual(config.driveFolder, 'my-backups');
  assert.strictEqual(config.driveFolderId, 'abc123');
  assert.strictEqual(config.credentialsPath, '/run/creds.json');
});

test('reports every problem in one error', () => {
  assert.throws(
    () =>
      getConfig({
        BACKUP_ENCRYPTION_KEY: 'not-hex',
        BACKUP_SCHEDULE: 'every day',
      }),
    (error) =>
      /MONGO_URI is required/.test(error.message) &&
      /BACKUP_ENCRYPTION_KEY must be 64 hex/.test(error.message) &&
      /BACKUP_SCHEDULE is not a valid cron/.test(error.message)
  );
});

test('requires the encryption key and a database in the URI', () => {
  assert.throws(
    () => getConfig({ MONGO_URI: 'mongodb://mongo:27017' }),
    (error) =>
      /BACKUP_ENCRYPTION_KEY is required/.test(error.message) &&
      /must name a database/.test(error.message)
  );
});

test('getDriveConfig needs no MongoDB or key settings', () => {
  const { getDriveConfig } = require('../src/config');
  assert.deepStrictEqual(getDriveConfig({}), {
    driveFolder: 'backups',
    driveFolderId: null,
    credentialsPath: './credentials.json',
  });
});
