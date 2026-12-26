// Deterministic demo data for the Phase 7 backup flow: a family app's collections with
// ObjectId references, Dates, integers, floats, nulls, booleans and nested arrays.
const { createRequire } = require('module');
const path = require('path');

const backupRequire = createRequire(path.join(__dirname, '../../packages/backup/package.json'));
const { ObjectId } = backupRequire('mongodb');

const SCRATCH_DATABASE = 'server_backup_demo';

function buildSeed() {
  const familyId = new ObjectId();
  const userIds = [0, 1, 2].map(() => new ObjectId());
  const itemIds = Array.from({ length: 20 }, () => new ObjectId());
  const base = Date.parse('2026-01-01T08:00:00.000Z');

  return {
    families: [{ _id: familyId, name: 'Demo family', ownerId: userIds[0], createdAt: new Date(base) }],
    users: userIds.map((_id, i) => ({
      _id,
      email: `member${i}@example.com`,
      familyId,
      roleInFamily: i === 0 ? 'OWNER' : 'MEMBER',
      isVerified: true,
      language: i === 2 ? 'pl' : 'en',
      lastLoginAt: i === 1 ? null : new Date(base + i * 86400000),
      createdAt: new Date(base + i * 3600000),
    })),
    purchases: Array.from({ length: 200 }, (_, i) => ({
      _id: new ObjectId(),
      familyId,
      userId: userIds[i % 3],
      title: `Purchase ${i}`,
      amount: i % 2 === 0 ? i + 1 : (i + 1) / 4,
      quantity: (i % 5) + 1,
      tags: ['food', i % 2 ? 'weekly' : 'monthly'],
      lines: [{ itemId: itemIds[i % itemIds.length], price: 1.25 * (i % 7), note: null }],
      date: new Date(base + i * 6 * 3600000),
    })),
    inventoryitems: itemIds.map((_id, i) => ({
      _id,
      familyId,
      name: `Item ${i}`,
      unit: i % 2 ? 'L' : 'kg',
      minThreshold: i % 4,
      isArchived: i === 19,
      updatedAt: new Date(base + i * 60000),
    })),
    inventorymovements: Array.from({ length: 100 }, (_, i) => ({
      _id: new ObjectId(),
      familyId,
      itemId: itemIds[i % itemIds.length],
      delta: i % 3 === 0 ? -1 : 2,
      reason: i % 3 === 0 ? 'LIST_CHECKOUT' : 'PURCHASE',
      createdAt: new Date(base + i * 900000),
    })),
  };
}

async function seedDatabase(client, seed = buildSeed(), databaseName = SCRATCH_DATABASE) {
  if (databaseName === 'server') throw new Error('Refusing to seed the real "server" database');
  const database = client.db(databaseName);
  await database.dropDatabase();
  for (const [name, documents] of Object.entries(seed)) {
    await database.collection(name).insertMany(documents);
  }
  return seed;
}

module.exports = { buildSeed, seedDatabase, SCRATCH_DATABASE };
