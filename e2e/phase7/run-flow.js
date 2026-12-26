// Phase 7 flow: back up, thin old backups, lose data, restore, on a real MongoDB.
// Run through verify-flow.sh, which starts the compose `mongo` replica set first.
// MONGO_URI must name the scratch database; Google Drive is the in-memory fake from the
// backup package's tests, so no credentials are needed.
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { createRequire } = require('module');
const { seedDatabase, buildSeed, SCRATCH_DATABASE } = require('./seed-demo');

const backupDir = path.join(__dirname, '../../packages/backup');
const backupRequire = createRequire(path.join(backupDir, 'package.json'));
const { MongoClient, ObjectId, BSON } = backupRequire('mongodb');
const BackupService = backupRequire('./src/BackupService');
const DatabaseManager = backupRequire('./src/DatabaseManager');
const FileManager = backupRequire('./src/FileManager');
const GoogleDriveManager = backupRequire('./src/GoogleDriveManager');
const { restoreBackup } = backupRequire('./src/restoreService');
const { decrypt, isEncrypted } = backupRequire('./src/crypto');
const { createFakeDrive, folder } = backupRequire('./tests/helpers/fakeDrive');

const { EJSON } = BSON;
const MONGO_URI =
  process.env.MONGO_URI || `mongodb://127.0.0.1:27017/${SCRATCH_DATABASE}?directConnection=true`;
const KEY = crypto.randomBytes(32).toString('hex');
const DAY = 24 * 3600 * 1000;
const MIN = 60 * 1000;
const NOW = Date.now();

// Fails fast when MongoDB is unreachable instead of waiting out the 30 s default.
class QuickMongoClient extends MongoClient {
  constructor(uri) {
    super(uri, { serverSelectionTimeoutMS: 2500 });
  }
}

function step(message) {
  console.log(`\n== ${message}`);
}

function ok(message) {
  console.log(`   ok: ${message}`);
}

const hashName = (label) =>
  crypto.createHash('sha256').update(`synthetic-${label}`).digest('hex') + '.json';

// Independent string-keyed buckets, so thinning is checked without reusing retention.js.
const BUCKETS = {
  hour: (iso) => iso.slice(0, 13),
  day: (iso) => iso.slice(0, 10),
  month: (iso) => iso.slice(0, 7),
  week: (iso) => {
    const day = new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
    return new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10);
  },
};

function syntheticSeries(name, fromDays, toDays, stepMs) {
  const files = [];
  for (let t = NOW - toDays * DAY; t <= NOW - fromDays * DAY; t += stepMs) {
    const createdTime = new Date(t).toISOString();
    files.push({
      id: `${name}-${t}`,
      name: hashName(`${name}-${t}`),
      parents: ['folder-1'],
      createdTime,
    });
  }
  return files;
}

function lastPerBucket(files, granularity) {
  const last = new Map();
  for (const file of files) {
    const key = BUCKETS[granularity](file.createdTime);
    const current = last.get(key);
    if (!current || file.createdTime >= current.createdTime) last.set(key, file);
  }
  return [...last.values()].map((file) => file.id).sort();
}

function canonical(documents) {
  return documents
    .map((doc) => EJSON.stringify(doc, { relaxed: false }))
    .sort();
}

async function readAll(client) {
  const database = client.db(SCRATCH_DATABASE);
  const result = {};
  for (const { name } of await database.listCollections().toArray()) {
    result[name] = await database.collection(name).find({}).toArray();
  }
  return result;
}

async function main() {
  assert.ok(
    new URL(MONGO_URI.replace(/^mongodb:/, 'http:')).pathname === `/${SCRATCH_DATABASE}`,
    `MONGO_URI must name the scratch database "${SCRATCH_DATABASE}", never "server"`
  );

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'phase7-'));
  const client = new MongoClient(MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  await client.connect();

  try {
    step('Seed the scratch database');
    const seed = await seedDatabase(client, buildSeed());
    const seededCounts = Object.fromEntries(Object.entries(seed).map(([k, v]) => [k, v.length]));
    ok(`seeded ${JSON.stringify(seededCounts)}`);

    // Drive with synthetic history in four tiers plus a dense recent series.
    const young = syntheticSeries('young', 0.01, 2, 5 * MIN);
    const hourly = syntheticSeries('hourly', 40, 42, 10 * MIN);
    const daily = syntheticSeries('daily', 120, 122, 30 * MIN);
    const weekly = syntheticSeries('weekly', 220, 240, 6 * 3600 * 1000);
    const monthly = syntheticSeries('monthly', 500, 560, 12 * 3600 * 1000);
    const history = [...young, ...hourly, ...daily, ...weekly, ...monthly];
    const fake = createFakeDrive({ files: [folder('folder-1', 'backups'), ...history], pageSize: 500 });

    const config = {
      mongoUri: MONGO_URI,
      databaseName: SCRATCH_DATABASE,
      driveFolder: 'backups',
      driveFolderId: null,
      encryptionKey: KEY,
      retentionEnabled: true,
    };
    const driveManager = new GoogleDriveManager({ drive: fake.drive });
    const databaseManager = new DatabaseManager({
      mongoUri: MONGO_URI,
      databaseName: SCRATCH_DATABASE,
      MongoClientImpl: QuickMongoClient,
    });
    const service = new BackupService({
      config,
      databaseManager,
      fileManager: new FileManager({ tempDir }),
      googleDriveManager: driveManager,
    });

    step('First run uploads one encrypted file and thins the synthetic history');
    const first = await service.start();
    assert.strictEqual(first.status, 'uploaded', JSON.stringify(first));
    const uploaded = fake.calls.create[0];
    assert.ok(isEncrypted(uploaded.content), 'the uploaded file is encrypted');
    assert.ok(!uploaded.content.includes('member0@example.com'), 'no plaintext in the upload');
    const payload = decrypt(uploaded.content, KEY).toString();
    assert.strictEqual(
      crypto.createHash('sha256').update(payload).digest('hex') + '.json',
      first.name,
      'the Drive name is the hash of the plaintext payload'
    );
    ok(`uploaded ${first.name.slice(0, 12)}…, ${uploaded.content.length} bytes, encrypted`);

    const alive = (files) => files.filter((f) => !fake.store.find((s) => s.id === f.id).trashed).map((f) => f.id).sort();
    assert.deepStrictEqual(alive(young), young.map((f) => f.id).sort(), 'nothing under a month old is trashed');
    assert.deepStrictEqual(alive(hourly), lastPerBucket(hourly, 'hour'), 'last backup of each hour survives');
    assert.deepStrictEqual(alive(daily), lastPerBucket(daily, 'day'), 'last backup of each day survives');
    assert.deepStrictEqual(alive(weekly), lastPerBucket(weekly, 'week'), 'last backup of each week survives');
    assert.deepStrictEqual(alive(monthly), lastPerBucket(monthly, 'month'), 'last backup of each month survives');
    const trashedTotal = fake.store.filter((f) => f.trashed).length;
    assert.strictEqual(first.pruned, trashedTotal);
    assert.ok(trashedTotal > 0.7 * (hourly.length + daily.length + weekly.length + monthly.length));
    ok(`retention moved ${trashedTotal} of ${history.length} synthetic backups to the trash`);

    step('A second run with unchanged data is skipped');
    const second = await service.start();
    assert.strictEqual(second.status, 'skipped');
    assert.strictEqual(second.reason, 'unchanged');
    assert.strictEqual(fake.calls.create.length, 1);
    ok('nothing uploaded');

    step('A run against an unreachable MongoDB fails and uploads nothing');
    const unreachable = new BackupService({
      config,
      databaseManager: new DatabaseManager({
        mongoUri: 'mongodb://127.0.0.1:1/' + SCRATCH_DATABASE,
        databaseName: SCRATCH_DATABASE,
        MongoClientImpl: QuickMongoClient,
      }),
      fileManager: new FileManager({ tempDir }),
      googleDriveManager: driveManager,
    });
    const failed = await unreachable.start();
    assert.strictEqual(failed.status, 'failed');
    assert.strictEqual(fake.calls.create.length, 1);
    ok(`failed with: ${failed.error.slice(0, 80)}`);

    step('Lose the data');
    for (const name of Object.keys(seed)) {
      await client.db(SCRATCH_DATABASE).collection(name).deleteMany({});
    }
    const emptied = await readAll(client);
    assert.ok(Object.values(emptied).every((docs) => docs.length === 0));
    ok('every collection is empty');

    const restoreArgs = {
      config,
      fileName: first.name,
      googleDriveManager: driveManager,
      databaseManager,
      safetyDumpDir: path.join(tempDir, 'safety-dumps'),
      tempDir,
      log: () => {},
    };

    step('Restore without confirmation changes nothing');
    const unconfirmed = await restoreBackup(restoreArgs);
    assert.strictEqual(unconfirmed.status, 'needs-confirmation');
    assert.deepStrictEqual(unconfirmed.summary, seededCounts);
    const stillEmpty = await readAll(client);
    assert.ok(Object.values(stillEmpty).every((docs) => docs.length === 0));
    ok('database still empty, summary matches the seed');

    step('Confirmed restore brings the data back with types intact');
    const restored = await restoreBackup({ ...restoreArgs, confirm: true });
    assert.strictEqual(restored.status, 'restored');
    assert.ok(fs.existsSync(restored.safetyDump), 'safety dump exists');
    assert.ok(isEncrypted(fs.readFileSync(restored.safetyDump)), 'safety dump is encrypted');

    const after = await readAll(client);
    for (const [name, documents] of Object.entries(seed)) {
      assert.strictEqual(after[name].length, documents.length, `${name}: document count`);
      assert.deepStrictEqual(canonical(after[name]), canonical(documents), `${name}: documents equal the seed`);
    }
    const sample = after.purchases[0];
    assert.ok(sample._id instanceof ObjectId && sample.userId instanceof ObjectId);
    assert.ok(sample.date instanceof Date);
    ok(`restored ${JSON.stringify(seededCounts)}; ObjectId and Date types intact`);
    ok(`safety dump written to ${path.basename(restored.safetyDump)}`);

    console.log('\nPhase 7 flow passed.');
  } finally {
    await client.db(SCRATCH_DATABASE).dropDatabase().catch(() => {});
    await client.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error('\nPhase 7 flow FAILED:', error.message);
  console.error(error.stack);
  process.exit(1);
});
