const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { BSON, ObjectId } = require('mongodb');
const DatabaseManager = require('../src/DatabaseManager');
const GoogleDriveManager = require('../src/GoogleDriveManager');
const { restoreBackup } = require('../src/restoreService');
const { encrypt, decrypt } = require('../src/crypto');
const { createFakeDrive, folder } = require('./helpers/fakeDrive');
const { createFakeMongo } = require('./helpers/fakeMongo');

const { EJSON } = BSON;
const KEY = crypto.randomBytes(32).toString('hex');
const OTHER_KEY = crypto.randomBytes(32).toString('hex');
const config = { driveFolder: 'backups', driveFolderId: null, encryptionKey: KEY };

const userId = new ObjectId();
const created = new Date('2026-03-01T10:00:00.000Z');
const BACKUP_DOCS = {
  users: [{ _id: userId, email: 'ann@example.com', createdAt: created }],
  purchases: [{ _id: new ObjectId(), userId, amount: 12.5, date: created }],
};
const BACKUP_PAYLOAD = EJSON.stringify(BACKUP_DOCS, { relaxed: false });
const CURRENT_DOCS = {
  users: [{ _id: new ObjectId(), email: 'old@example.com' }],
  purchases: [{ _id: new ObjectId(), amount: 1 }],
  leftovers: [{ _id: new ObjectId(), note: 'not in the backup' }],
};

function setup({ content = encrypt(BACKUP_PAYLOAD, KEY), mongoOptions } = {}) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'restore-test-'));
  const safetyDumpDir = path.join(tempDir, 'safety-dumps');
  const fakeDrive = createFakeDrive({
    files: [
      folder('f', 'backups'),
      { id: 'b1', name: 'abc.json', parents: ['f'], content },
    ],
  });
  const mongo = createFakeMongo({ data: CURRENT_DOCS, ...mongoOptions });
  const common = {
    config,
    fileName: 'abc.json',
    googleDriveManager: new GoogleDriveManager({ drive: fakeDrive.drive }),
    databaseManager: new DatabaseManager({
      mongoUri: 'mongodb://fake/demo',
      databaseName: 'demo',
      MongoClientImpl: mongo.MongoClientImpl,
    }),
    safetyDumpDir,
    tempDir,
    log: () => {},
  };
  return { common, mongo, tempDir, safetyDumpDir };
}

test('without confirmation the database is unchanged; dry run is the same', async () => {
  const { common, mongo } = setup();
  const before = mongo.snapshot();

  const unconfirmed = await restoreBackup(common);
  assert.strictEqual(unconfirmed.status, 'needs-confirmation');
  assert.deepStrictEqual(unconfirmed.summary, { users: 1, purchases: 1 });

  const dry = await restoreBackup({ ...common, dryRun: true });
  assert.strictEqual(dry.status, 'dry-run');

  assert.deepStrictEqual(mongo.snapshot(), before);
  assert.strictEqual(mongo.calls.length, 0);
});

test('the CLI exits non-zero without --yes and zero with --dry-run', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'restore-cli-'));
  const file = path.join(dir, 'backup.bak');
  fs.writeFileSync(file, encrypt(BACKUP_PAYLOAD, KEY));
  const env = {
    ...process.env,
    MONGO_URI: 'mongodb://127.0.0.1:1/demo',
    BACKUP_ENCRYPTION_KEY: KEY,
  };
  const script = path.join(__dirname, '..', 'restore.js');

  const plain = spawnSync(process.execPath, [script, '--from-file', file], { env });
  assert.strictEqual(plain.status, 1);

  const dry = spawnSync(process.execPath, [script, '--from-file', file, '--dry-run'], { env });
  assert.strictEqual(dry.status, 0);

  const noArgs = spawnSync(process.execPath, [script], { env });
  assert.strictEqual(noArgs.status, 1);
});

test('with confirmation the safety dump exists before any collection is cleared', async () => {
  let dumpsAtFirstDelete;
  const { common, mongo, safetyDumpDir } = setup({
    mongoOptions: {
      hooks: {
        beforeDelete: () => {
          if (dumpsAtFirstDelete === undefined) {
            dumpsAtFirstDelete = fs.existsSync(safetyDumpDir) ? fs.readdirSync(safetyDumpDir) : [];
          }
        },
      },
    },
  });

  const result = await restoreBackup({ ...common, confirm: true });

  assert.strictEqual(result.status, 'restored');
  assert.strictEqual(dumpsAtFirstDelete.length, 1);

  const dumped = EJSON.parse(decrypt(fs.readFileSync(result.safetyDump), KEY).toString(), {
    relaxed: false,
  });
  assert.strictEqual(dumped.users[0].email, 'old@example.com');
  assert.strictEqual(dumped.leftovers.length, 1);

  const after = mongo.snapshot();
  assert.strictEqual(after.users[0].email, 'ann@example.com');
  assert.ok(after.users[0]._id.equals(userId));
  assert.deepStrictEqual(after.users[0].createdAt, created);
  assert.ok(after.purchases[0].userId.equals(userId));
  assert.deepStrictEqual(after.leftovers, []);
});

test('a failing safety dump leaves the database untouched', async () => {
  const { common, mongo, tempDir } = setup();
  const blocker = path.join(tempDir, 'not-a-directory');
  fs.writeFileSync(blocker, 'x');
  const before = mongo.snapshot();

  await assert.rejects(
    () => restoreBackup({ ...common, confirm: true, safetyDumpDir: path.join(blocker, 'dumps') })
  );

  assert.deepStrictEqual(mongo.snapshot(), before);
  assert.strictEqual(mongo.deleteCalls().length, 0);
});

test('a wrong key and a tampered file fail before any deletion', async () => {
  const wrongKey = setup();
  await assert.rejects(
    () => restoreBackup({ ...wrongKey.common, config: { ...config, encryptionKey: OTHER_KEY }, confirm: true }),
    /wrong key or the file was modified/
  );
  assert.strictEqual(wrongKey.mongo.deleteCalls().length, 0);

  const tampered = Buffer.from(encrypt(BACKUP_PAYLOAD, KEY));
  tampered[tampered.length - 1] ^= 0xff;
  const modified = setup({ content: tampered });
  await assert.rejects(
    () => restoreBackup({ ...modified.common, confirm: true }),
    /wrong key or the file was modified/
  );
  assert.strictEqual(modified.mongo.deleteCalls().length, 0);
  assert.ok(!fs.existsSync(modified.safetyDumpDir));
});

test('a legacy plaintext backup still restores', async () => {
  const legacy = JSON.stringify({
    users: [{ _id: userId.toHexString(), email: 'legacy@example.com', createdAt: created.toISOString() }],
  });
  const { common, mongo } = setup({ content: Buffer.from(legacy) });

  const result = await restoreBackup({ ...common, confirm: true });

  assert.strictEqual(result.status, 'restored');
  const restored = mongo.snapshot().users[0];
  assert.ok(restored._id instanceof ObjectId);
  assert.deepStrictEqual(restored.createdAt, created);
});

for (const [label, payload, message] of [
  ['an empty object', '{}', /no collections/],
  ['only empty collections', '{"users":[],"purchases":[]}', /no documents/],
  ['a non-array collection', '{"users":{"a":1}}', /not an array/],
  ['a non-document entry', '{"users":["text"]}', /not a document/],
  ['an operator key', '{"users":[{"$set":{"role":"admin"}}]}', /key starting with "\$"/],
  ['a nested operator key', '{"users":[{"profile":{"x":[{"$where":"1"}]}}]}', /key starting with "\$"/],
  ['a system collection', '{"system.users":[{"a":1}]}', /not allowed/],
  ['blank content', '   ', /empty|Invalid backup JSON/],
]) {
  test(`rejects ${label} before any deletion`, async () => {
    const { common, mongo } = setup({ content: Buffer.from(payload) });
    const before = mongo.snapshot();

    await assert.rejects(() => restoreBackup({ ...common, confirm: true }), message);

    assert.strictEqual(mongo.deleteCalls().length, 0);
    assert.deepStrictEqual(mongo.snapshot(), before);
  });
}

test('a mid-restore insert failure names the safety dump and the replaced collections', async () => {
  const { common, safetyDumpDir } = setup({ mongoOptions: { failInsertOn: 'purchases' } });

  await assert.rejects(
    () => restoreBackup({ ...common, confirm: true }),
    (error) => {
      const dumps = fs.readdirSync(safetyDumpDir);
      assert.strictEqual(dumps.length, 1);
      assert.ok(error.message.includes(path.join(safetyDumpDir, dumps[0])));
      assert.match(error.message, /collection "purchases"/);
      assert.match(error.message, /Collections already replaced: users/);
      assert.deepStrictEqual(error.replacedCollections, ['users']);
      return true;
    }
  );
});

test('a missing backup file is reported by name', async () => {
  const { common } = setup();
  await assert.rejects(
    () => restoreBackup({ ...common, fileName: 'missing.json' }),
    /"missing.json" not found/
  );
});

test('--from-file restores a safety dump', async () => {
  const first = setup();
  const result = await restoreBackup({ ...first.common, confirm: true });

  const second = setup({ content: Buffer.from('{}') });
  const again = await restoreBackup({
    ...second.common,
    fileName: undefined,
    localFile: result.safetyDump,
    confirm: true,
  });

  assert.strictEqual(again.status, 'restored');
  assert.strictEqual(second.mongo.snapshot().users[0].email, 'old@example.com');
});
