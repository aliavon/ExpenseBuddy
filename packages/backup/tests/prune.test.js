const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const BackupService = require('../src/BackupService');
const FileManager = require('../src/FileManager');
const GoogleDriveManager = require('../src/GoogleDriveManager');
const { pruneBackups } = require('../src/pruneService');
const { runPrune } = require('../src/pruneCli');
const { selectBackupsToDelete } = require('../src/retention');
const { getConfig } = require('../src/config');
const { createFakeDrive, folder } = require('./helpers/fakeDrive');

const KEY = crypto.randomBytes(32).toString('hex');
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = new Date();

const hashName = (n) => crypto.createHash('sha256').update(`backup-${n}`).digest('hex') + '.json';
const aged = (n, ageMs) => ({
  id: `old-${n}`,
  name: hashName(n),
  parents: ['f'],
  createdTime: new Date(NOW.getTime() - ageMs).toISOString(),
});

// Five backups within one hour about 40 days ago (the last one stays, four are thinned),
// three in the last days (kept), and a file that is not a backup, in the same hour as the
// five (never touched). The hour is aligned so the test does not depend on the clock time.
function folderWithHistory() {
  const anchor = Math.floor((NOW.getTime() - 40 * DAY) / HOUR) * HOUR + 10 * 60 * 1000;
  const at = (id, ms) => ({ id, name: hashName(id), parents: ['f'], createdTime: new Date(ms).toISOString() });
  return [
    folder('f', 'backups'),
    ...[0, 1, 2, 3, 4].map((i) => at(`old-h${i}`, anchor + i * 60 * 1000)),
    ...[1, 2, 3].map((i) => aged(`r${i}`, i * DAY)),
    { id: 'notes', name: 'notes.txt', parents: ['f'], createdTime: new Date(anchor + 150 * 1000).toISOString() },
  ];
}

function serviceWith(files, configOverrides = {}, driveOptions = {}) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prune-test-'));
  const fake = createFakeDrive({ files, ...driveOptions });
  const service = new BackupService({
    config: {
      driveFolder: 'backups',
      driveFolderId: null,
      encryptionKey: KEY,
      retentionEnabled: true,
      ...configOverrides,
    },
    databaseManager: { getMongoData: async () => '{"users":[{"a":1}]}' },
    fileManager: new FileManager({ tempDir }),
    googleDriveManager: new GoogleDriveManager({ drive: fake.drive }),
    now: () => NOW,
  });
  return { service, fake };
}

const trashedIds = (fake) => fake.store.filter((f) => f.trashed).map((f) => f.id).sort();
// listBackups queries a folder without a name filter; getFileData always has one.
const listBackupsCalls = (fake) => fake.calls.list.filter((q) => q.includes('in parents') && !q.includes('name =')).length;

test('after an upload exactly the files chosen by the policy are trashed', async () => {
  const files = folderWithHistory();
  const { service, fake } = serviceWith(files);
  const backups = files.filter((f) => /^[0-9a-f]{64}\.json$/.test(f.name));
  const expected = selectBackupsToDelete(backups, NOW).map((f) => f.id).sort();

  const result = await service.start();

  assert.strictEqual(result.status, 'uploaded');
  assert.strictEqual(expected.length, 4);
  assert.deepStrictEqual(trashedIds(fake), expected);
  assert.strictEqual(result.pruned, 4);
  assert.strictEqual(result.pruneError, undefined);
  assert.ok(!trashedIds(fake).includes('notes'));
  assert.ok(!fake.store.find((f) => f.id === 'old-r1').trashed);
});

test('listBackups returns every file across pages, newest first', async () => {
  const files = [folder('f', 'backups'), ...Array.from({ length: 10 }, (_, i) => aged(`p${i}`, (i + 1) * DAY))];
  const fake = createFakeDrive({ files, pageSize: 3 });
  const manager = new GoogleDriveManager({ drive: fake.drive });

  const listed = await manager.listBackups(fake.drive, 'f');

  assert.strictEqual(listed.length, 10);
  assert.deepStrictEqual(
    listed.map((f) => f.createdTime),
    [...listed.map((f) => f.createdTime)].sort().reverse()
  );
  assert.ok(fake.calls.list.length >= 4);
});

test('a listing error leaves the upload result intact and reports pruneError', async () => {
  const { service, fake } = serviceWith(folderWithHistory());
  const original = fake.drive.files.list;
  fake.drive.files.list = async (params) => {
    if (params.fields) throw new Error('drive listing is down');
    return original(params);
  };

  const result = await service.start();

  assert.strictEqual(result.status, 'uploaded');
  assert.match(result.pruneError, /drive listing is down/);
  assert.deepStrictEqual(trashedIds(fake), []);
});

test('a file that cannot be trashed is reported and the others are still trashed', async () => {
  const { service, fake } = serviceWith(folderWithHistory());
  const original = fake.drive.files.update;
  fake.drive.files.update = async (params) => {
    if (params.fileId === 'old-h1') throw new Error('permission denied');
    return original(params);
  };

  const result = await service.start();

  assert.strictEqual(result.status, 'uploaded');
  assert.strictEqual(result.pruned, 3);
  assert.match(result.pruneError, /1 file\(s\) could not be trashed: permission denied/);
});

test('skipped and failed runs do not prune', async () => {
  const unchanged = serviceWith(folderWithHistory());
  await unchanged.service.start();
  const before = listBackupsCalls(unchanged.fake);
  const second = await unchanged.service.start();
  assert.strictEqual(second.reason, 'unchanged');
  assert.strictEqual(listBackupsCalls(unchanged.fake), before);

  const failing = serviceWith(folderWithHistory());
  failing.service.databaseManager.getMongoData = async () => {
    throw new Error('mongo is down');
  };
  const failed = await failing.service.start();
  assert.strictEqual(failed.status, 'failed');
  assert.strictEqual(listBackupsCalls(failing.fake), 0);
  assert.deepStrictEqual(trashedIds(failing.fake), []);
});

test('BACKUP_RETENTION=off prevents pruning', async () => {
  const { service, fake } = serviceWith(folderWithHistory(), { retentionEnabled: false });
  const result = await service.start();

  assert.strictEqual(result.status, 'uploaded');
  assert.strictEqual(result.pruned, undefined);
  assert.deepStrictEqual(trashedIds(fake), []);
  assert.strictEqual(listBackupsCalls(fake), 0);
});

test('the BACKUP_RETENTION setting is read by getConfig', () => {
  const base = {
    MONGO_URI: 'mongodb://mongo:27017/server',
    BACKUP_ENCRYPTION_KEY: KEY,
  };
  assert.strictEqual(getConfig(base).retentionEnabled, true);
  assert.strictEqual(getConfig({ ...base, BACKUP_RETENTION: 'off' }).retentionEnabled, false);
  assert.throws(() => getConfig({ ...base, BACKUP_RETENTION: 'maybe' }), /BACKUP_RETENTION/);
});

test('pruneBackups with dryRun selects but trashes nothing', async () => {
  const fake = createFakeDrive({ files: folderWithHistory() });
  const manager = new GoogleDriveManager({ drive: fake.drive });

  const result = await pruneBackups({
    googleDriveManager: manager,
    drive: fake.drive,
    folderId: 'f',
    now: NOW,
    dryRun: true,
  });

  assert.strictEqual(result.candidates.length, 4);
  assert.deepStrictEqual(result.trashed, []);
  assert.strictEqual(fake.calls.update.length, 0);
});

test('prune CLI: --dry-run prints the plan and trashes nothing, without it the files are trashed', async () => {
  const fake = createFakeDrive({ files: folderWithHistory() });
  const manager = new GoogleDriveManager({ drive: fake.drive });
  const driveConfig = { driveFolder: 'backups', driveFolderId: null };
  const lines = [];
  const common = { googleDriveManager: manager, driveConfig, now: NOW, log: (l) => lines.push(l), logError: () => {} };

  const dry = await runPrune({ ...common, argv: ['--dry-run'] });
  assert.strictEqual(dry, 0);
  assert.strictEqual(lines.filter((l) => l.startsWith('would trash')).length, 4);
  assert.strictEqual(fake.calls.update.length, 0);

  const real = await runPrune({ ...common, argv: [] });
  assert.strictEqual(real, 0);
  assert.strictEqual(fake.calls.update.length, 4);
  assert.strictEqual(trashedIds(fake).length, 4);
});

test('prune CLI: unknown arguments and a missing folder exit with 1', async () => {
  const fake = createFakeDrive({ files: [] });
  const manager = new GoogleDriveManager({ drive: fake.drive });
  const common = { googleDriveManager: manager, driveConfig: { driveFolder: 'backups' }, now: NOW, log: () => {}, logError: () => {} };

  assert.strictEqual(await runPrune({ ...common, argv: ['--force'] }), 1);
  assert.strictEqual(await runPrune({ ...common, argv: [] }), 1);
});
