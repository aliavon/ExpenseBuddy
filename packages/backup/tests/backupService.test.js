const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const BackupService = require('../src/BackupService');
const FileManager = require('../src/FileManager');
const GoogleDriveManager = require('../src/GoogleDriveManager');
const { encrypt, decrypt, isEncrypted } = require('../src/crypto');
const { createFakeDrive, folder } = require('./helpers/fakeDrive');

const KEY = crypto.randomBytes(32).toString('hex');
const PAYLOAD = '{"users":[{"_id":{"$oid":"5f1d7f3e8a1b2c3d4e5f6a7b"},"email":"ann@example.com"}]}';

function setup({ payload = PAYLOAD, exportError, files } = {}) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-test-'));
  const fake = createFakeDrive({ files: files || [folder('folder-1', 'backups')] });
  let exports = 0;
  const databaseManager = {
    async getMongoData() {
      exports += 1;
      if (exportError) throw exportError;
      return payload;
    },
  };
  const config = { driveFolder: 'backups', driveFolderId: null, encryptionKey: KEY };
  const service = new BackupService({
    config,
    databaseManager,
    fileManager: new FileManager({ tempDir }),
    googleDriveManager: new GoogleDriveManager({ drive: fake.drive }),
  });
  return { service, fake, tempDir, exportCount: () => exports };
}

test('uploads one encrypted file named after the plaintext hash', async () => {
  const { service, fake, tempDir } = setup();
  const result = await service.start();
  const expectedName = crypto.createHash('sha256').update(PAYLOAD).digest('hex') + '.json';

  assert.strictEqual(result.status, 'uploaded');
  assert.strictEqual(result.name, expectedName);
  assert.strictEqual(fake.calls.create.length, 1);

  const uploaded = fake.calls.create[0];
  assert.strictEqual(uploaded.name, expectedName);
  assert.strictEqual(isEncrypted(uploaded.content), true);
  assert.ok(!uploaded.content.includes('ann@example.com'));
  assert.strictEqual(decrypt(uploaded.content, KEY).toString(), PAYLOAD);
  assert.deepStrictEqual(fs.readdirSync(tempDir), []);
});

test('a second run with unchanged data skips the upload', async () => {
  const { service, fake } = setup();
  await service.start();
  const second = await service.start();

  assert.strictEqual(second.status, 'skipped');
  assert.strictEqual(second.reason, 'unchanged');
  assert.strictEqual(fake.calls.create.length, 1);
});

test('changed data uploads a second file', async () => {
  const { service, fake } = setup();
  await service.start();
  service.databaseManager.getMongoData = async () => PAYLOAD.replace('ann', 'bob');
  const second = await service.start();

  assert.strictEqual(second.status, 'uploaded');
  assert.strictEqual(fake.calls.create.length, 2);
});

test('a failing export is reported and nothing is uploaded', async () => {
  const { service, fake, tempDir } = setup({ exportError: new Error('mongo is down') });
  const result = await service.start();

  assert.strictEqual(result.status, 'failed');
  assert.match(result.error, /mongo is down/);
  assert.strictEqual(fake.calls.create.length, 0);
  assert.deepStrictEqual(fs.readdirSync(tempDir), []);
});

test('a missing Drive folder is reported as a failed run', async () => {
  const { service, fake } = setup({ files: [] });
  const result = await service.start();

  assert.strictEqual(result.status, 'failed');
  assert.match(result.error, /not found/);
  assert.strictEqual(fake.calls.create.length, 0);
});

test('the temp file is removed when the upload throws', async () => {
  const { service, fake, tempDir } = setup();
  fake.drive.files.create = async () => {
    throw new Error('quota exceeded');
  };
  const result = await service.start();

  assert.strictEqual(result.status, 'failed');
  assert.match(result.error, /quota exceeded/);
  assert.deepStrictEqual(fs.readdirSync(tempDir), []);
});

test('a tick that fires while a run is in flight is skipped', async () => {
  const { service, exportCount } = setup();
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  const original = service.databaseManager.getMongoData;
  service.databaseManager.getMongoData = async () => {
    await gate;
    return original();
  };

  const first = service.start();
  const overlapping = await service.start();
  assert.strictEqual(overlapping.status, 'skipped');
  assert.match(overlapping.reason, /in progress/);

  release();
  const firstResult = await first;
  assert.strictEqual(firstResult.status, 'uploaded');
  assert.strictEqual(exportCount(), 1);

  const afterwards = await service.start();
  assert.strictEqual(afterwards.reason, 'unchanged');
});

test('two runs create distinct temp files', async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-test-'));
  const files = new FileManager({ tempDir });
  const first = await files.createBackupFile(encrypt('a', KEY));
  const second = await files.createBackupFile(encrypt('b', KEY));
  assert.notStrictEqual(first.filePath, second.filePath);
  first.cleanup();
  second.cleanup();
  first.cleanup();
  assert.deepStrictEqual(fs.readdirSync(tempDir), []);
});
