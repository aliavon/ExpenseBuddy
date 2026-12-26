const test = require('node:test');
const assert = require('node:assert');
const { ObjectId, BSON } = require('mongodb');
const { reviveValue, parseBackupPayload } = require('../src/DatabaseManager');

const { EJSON } = BSON;
const HEX = '5f1d7f3e8a1b2c3d4e5f6a7b';
const ISO = '2026-03-01T10:20:30.000Z';

function assertObjectId(value, hex = HEX) {
  assert.ok(value instanceof ObjectId, `expected ObjectId, got ${typeof value}: ${value}`);
  assert.strictEqual(value.toHexString(), hex);
}

function assertDate(value, iso = ISO) {
  assert.ok(value instanceof Date, `expected Date, got ${typeof value}: ${value}`);
  assert.strictEqual(value.toISOString(), iso);
}

for (const key of ['_id', 'id', 'userId', 'familyId', 'family_id', 'owner_id']) {
  test(`revives a 24-hex string under the id-like key "${key}"`, () => {
    assertObjectId(reviveValue(HEX, key));
  });
}

for (const [label, key, value] of [
  ['a 24-hex string under a non-id key', 'token', HEX],
  ['a 24-hex string under a key that only contains "id"', 'identity', HEX],
  ['a 23-character string under an id key', 'userId', HEX.slice(1)],
  ['a non-hex string of the right length under an id key', 'userId', 'z'.repeat(24)],
  ['an empty string under an id key', '_id', ''],
]) {
  test(`keeps ${label} as a string`, () => {
    assert.strictEqual(reviveValue(value, key), value);
  });
}

for (const key of ['date', 'createdAt', 'updatedAt', 'validUntil', 'tokenExpires', 'startOn', 'created_at', 'purchase_date']) {
  test(`revives an ISO string under the date-like key "${key}"`, () => {
    assertDate(reviveValue(ISO, key));
  });
}

test('revives ISO strings with an offset and without milliseconds', () => {
  assertDate(reviveValue('2026-03-01T11:20:30+01:00', 'createdAt'));
  assertDate(reviveValue('2026-03-01T10:20:30Z', 'createdAt'), '2026-03-01T10:20:30.000Z');
});

for (const [label, key, value] of [
  ['an ISO string under a non-date key', 'note', ISO],
  ['an ISO string under a near-miss key', 'updatedBy', ISO],
  ['a date-only string', 'createdAt', '2026-03-01'],
  ['free text under a date key', 'createdAt', 'tomorrow'],
  ['an out-of-range ISO-shaped string', 'createdAt', '2026-13-45T25:61:00Z'],
]) {
  test(`keeps ${label} as a string`, () => {
    assert.strictEqual(reviveValue(value, key), value);
  });
}

test('passes null, undefined, numbers and booleans through', () => {
  assert.strictEqual(reviveValue(null, 'userId'), null);
  assert.strictEqual(reviveValue(undefined, 'userId'), undefined);
  assert.strictEqual(reviveValue(42, 'createdAt'), 42);
  assert.strictEqual(reviveValue(true, '_id'), true);
});

test('keeps existing ObjectId and Date instances as they are', () => {
  const id = new ObjectId();
  const date = new Date(ISO);
  assert.strictEqual(reviveValue(id, 'note'), id);
  assert.strictEqual(reviveValue(date, 'note'), date);
});

test('revives Extended JSON wrappers whatever the key', () => {
  assertObjectId(reviveValue({ $oid: HEX }, 'anything'));
  assertDate(reviveValue({ $date: ISO }, 'anything'));
  assertDate(reviveValue({ $date: { $numberLong: String(Date.parse(ISO)) } }, 'anything'));
  assert.strictEqual(reviveValue({ $numberLong: '1700000000000' }, 'n'), 1700000000000);
  assert.strictEqual(reviveValue({ $numberInt: '7' }, 'n'), 7);
  assert.strictEqual(reviveValue({ $numberDouble: '12.5' }, 'n'), 12.5);
});

test('revives nested objects and arrays with the child key', () => {
  const revived = reviveValue(
    {
      profile: { ownerId: HEX, created_at: ISO, label: HEX },
      items: [{ itemId: HEX, bought: false }, { itemId: 'not-an-id' }],
      history: [{ date: ISO }],
    },
    null
  );
  assertObjectId(revived.profile.ownerId);
  assertDate(revived.profile.created_at);
  assert.strictEqual(revived.profile.label, HEX);
  assertObjectId(revived.items[0].itemId);
  assert.strictEqual(revived.items[0].bought, false);
  assert.strictEqual(revived.items[1].itemId, 'not-an-id');
  assertDate(revived.history[0].date);
});

test('parseBackupPayload rejects empty, blank and malformed payloads', () => {
  assert.throws(() => parseBackupPayload(''), /empty/);
  assert.throws(() => parseBackupPayload('   \n'), /empty/);
  assert.throws(() => parseBackupPayload('{"users":['), /Invalid backup JSON/);
});

test('parseBackupPayload revives a legacy plain-JSON backup', () => {
  const parsed = parseBackupPayload(
    JSON.stringify({ users: [{ _id: HEX, email: 'a@example.com', createdAt: ISO }] })
  );
  assertObjectId(parsed.users[0]._id);
  assertDate(parsed.users[0].createdAt);
  assert.strictEqual(parsed.users[0].email, 'a@example.com');
});

test('parseBackupPayload accepts an already-parsed object', () => {
  const parsed = parseBackupPayload({ users: [{ _id: HEX }] });
  assertObjectId(parsed.users[0]._id);
});

test('parseBackupPayload passes a non-array collection through unrevived', () => {
  const parsed = parseBackupPayload('{"meta":{"_id":"' + HEX + '"},"users":[]}');
  assert.deepStrictEqual(parsed.meta, { _id: HEX });
});

test('a payload with real ObjectId and Date values survives stringify, parse and comparison', () => {
  const userId = new ObjectId();
  const original = {
    users: [
      {
        _id: userId,
        email: 'ann@example.com',
        createdAt: new Date(ISO),
        settings: { language: 'pl', limits: [1, 2.5, null, true] },
      },
    ],
    purchases: [
      {
        _id: new ObjectId(),
        userId,
        amount: 12.5,
        quantity: 3,
        date: new Date('2025-12-31T23:59:59.999Z'),
        tags: ['food', 'weekly'],
      },
    ],
  };

  const payload = EJSON.stringify(original, { relaxed: false });
  const parsed = parseBackupPayload(payload);

  assert.strictEqual(
    EJSON.stringify(parsed, { relaxed: false }),
    EJSON.stringify(original, { relaxed: false })
  );
  assert.ok(parsed.purchases[0].userId.equals(userId));
  assert.ok(parsed.users[0].createdAt instanceof Date);
  assert.strictEqual(parsed.purchases[0].quantity, 3);
  assert.strictEqual(parsed.purchases[0].amount, 12.5);
});
