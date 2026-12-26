const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { encrypt, decrypt, isEncrypted } = require('../src/crypto');

const KEY = crypto.randomBytes(32).toString('hex');
const OTHER_KEY = crypto.randomBytes(32).toString('hex');

test('round-trips a small and a multi-megabyte payload', () => {
  const small = Buffer.from('{"users":[{"name":"Ann"}]}');
  assert.deepStrictEqual(decrypt(encrypt(small, KEY), KEY), small);

  const large = crypto.randomBytes(5 * 1024 * 1024);
  assert.ok(decrypt(encrypt(large, KEY), KEY).equals(large));
});

test('accepts a string payload and an empty payload', () => {
  assert.strictEqual(decrypt(encrypt('plain text', KEY), KEY).toString(), 'plain text');
  assert.strictEqual(decrypt(encrypt('', KEY), KEY).length, 0);
});

test('two encryptions of the same input differ and hide the plaintext', () => {
  const secret = 'sensitive-family-income-data';
  const first = encrypt(secret, KEY);
  const second = encrypt(secret, KEY);
  assert.ok(!first.equals(second));
  assert.ok(!first.includes(secret));
});

test('decrypt throws with a wrong key', () => {
  assert.throws(() => decrypt(encrypt('data', KEY), OTHER_KEY), /wrong key or the file was modified/);
});

test('decrypt throws when one byte of the ciphertext or the tag changes', () => {
  const encrypted = encrypt('some payload that is long enough', KEY);
  const tagOffset = 5 + 12;
  const bodyOffset = 5 + 12 + 16;

  for (const offset of [tagOffset, bodyOffset, encrypted.length - 1]) {
    const tampered = Buffer.from(encrypted);
    tampered[offset] ^= 0xff;
    assert.throws(() => decrypt(tampered, KEY), /wrong key or the file was modified/);
  }
});

test('decrypt rejects data without the header and truncated data', () => {
  assert.throws(() => decrypt(Buffer.from('{"plain":true}'), KEY), /Not an encrypted backup/);
  assert.throws(() => decrypt(encrypt('x', KEY).subarray(0, 10), KEY), /Not an encrypted backup/);
});

test('isEncrypted tells encrypted output from Extended JSON', () => {
  assert.strictEqual(isEncrypted(encrypt('data', KEY)), true);
  assert.strictEqual(isEncrypted('{"users":[{"_id":{"$oid":"5f1d7f3e8a1b2c3d4e5f6a7b"}}]}'), false);
  assert.strictEqual(isEncrypted(Buffer.alloc(0)), false);
});

test('rejects a malformed key', () => {
  assert.throws(() => encrypt('data', 'short'), /64 hex characters/);
  assert.throws(() => decrypt(encrypt('data', KEY), 'zz'.repeat(32)), /64 hex characters/);
});
