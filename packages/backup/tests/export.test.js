const test = require('node:test');
const assert = require('node:assert');
const { ObjectId, BSON } = require('mongodb');
const DatabaseManager = require('../src/DatabaseManager');

const { EJSON } = BSON;

function fakeClientClass({ collections = {}, connectError, findError } = {}) {
  const state = { closed: 0 };
  class FakeClient {
    constructor(uri) {
      state.uri = uri;
    }
    async connect() {
      if (connectError) throw connectError;
    }
    db(name) {
      state.dbName = name;
      return {
        listCollections: () => ({
          toArray: async () => Object.keys(collections).map((n) => ({ name: n })),
        }),
        collection: (name) => ({
          find: () => ({
            toArray: async () => {
              if (findError) throw findError;
              return collections[name];
            },
          }),
        }),
      };
    }
    async close() {
      state.closed += 1;
    }
  }
  return { FakeClient, state };
}

function manager(clientOptions) {
  const { FakeClient, state } = fakeClientClass(clientOptions);
  const databaseManager = new DatabaseManager({
    mongoUri: 'mongodb://fake:27017/demo',
    databaseName: 'demo',
    MongoClientImpl: FakeClient,
  });
  return { databaseManager, state };
}

test('rejects with the connect error instead of returning a payload', async () => {
  const { databaseManager, state } = manager({
    connectError: new Error('connect ECONNREFUSED'),
  });
  await assert.rejects(() => databaseManager.getMongoData(), /ECONNREFUSED/);
  assert.strictEqual(state.closed, 1);
});

test('rejects with the read error of a collection', async () => {
  const { databaseManager } = manager({
    collections: { users: [{ _id: new ObjectId() }] },
    findError: new Error('cursor killed'),
  });
  await assert.rejects(() => databaseManager.getMongoData(), /cursor killed/);
});

test('rejects an export with no collections', async () => {
  const { databaseManager } = manager({ collections: {} });
  await assert.rejects(() => databaseManager.getMongoData(), /Empty export/);
});

test('rejects an export whose collections are all empty', async () => {
  const { databaseManager } = manager({ collections: { users: [], purchases: [] } });
  await assert.rejects(() => databaseManager.getMongoData(), /Empty export/);
});

test('exports Extended JSON that keeps ObjectId and Date values', async () => {
  const userId = new ObjectId();
  const created = new Date('2026-03-01T10:20:30.000Z');
  const { databaseManager, state } = manager({
    collections: {
      users: [{ _id: userId, createdAt: created }],
      purchases: [{ _id: new ObjectId(), userId, date: created, amount: 12.5 }],
    },
  });

  const payload = await databaseManager.getMongoData();
  const parsed = EJSON.parse(payload, { relaxed: false });

  assert.ok(parsed.users[0]._id.equals(userId));
  assert.deepStrictEqual(parsed.users[0].createdAt, created);
  assert.ok(parsed.purchases[0].userId.equals(userId));
  assert.deepStrictEqual(parsed.purchases[0].date, created);
  assert.strictEqual(state.uri, 'mongodb://fake:27017/demo');
  assert.strictEqual(state.dbName, 'demo');
  assert.strictEqual(state.closed, 1);
});
