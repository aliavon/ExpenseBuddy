const crypto = require('node:crypto');

// Layout of an encrypted backup: MAGIC | IV (12) | GCM tag (16) | ciphertext.
// The Drive file name stays the SHA-256 of the plaintext payload: a random IV makes
// every ciphertext different, so the "unchanged data, skip upload" check needs a
// name that does not depend on the ciphertext.
const MAGIC = Buffer.from('EBBK1');
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const ALGORITHM = 'aes-256-gcm';

function keyFromHex(keyHex) {
  if (typeof keyHex !== 'string' || !/^[0-9a-fA-F]{64}$/.test(keyHex)) {
    throw new Error('Encryption key must be 64 hex characters (32 bytes)');
  }
  return Buffer.from(keyHex, 'hex');
}

function encrypt(data, keyHex) {
  const key = keyFromHex(keyHex);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_LENGTH });
  const ciphertext = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), ciphertext]);
}

function isEncrypted(data) {
  const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
  return buffer.length >= MAGIC.length && buffer.subarray(0, MAGIC.length).equals(MAGIC);
}

// Throws on a wrong key or any modified byte (GCM authentication), never returns garbage.
function decrypt(data, keyHex) {
  const key = keyFromHex(keyHex);
  const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
  if (!isEncrypted(buffer) || buffer.length < MAGIC.length + IV_LENGTH + TAG_LENGTH) {
    throw new Error('Not an encrypted backup');
  }

  const ivStart = MAGIC.length;
  const tagStart = ivStart + IV_LENGTH;
  const bodyStart = tagStart + TAG_LENGTH;
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    key,
    buffer.subarray(ivStart, tagStart),
    { authTagLength: TAG_LENGTH }
  );
  decipher.setAuthTag(buffer.subarray(tagStart, bodyStart));

  try {
    return Buffer.concat([decipher.update(buffer.subarray(bodyStart)), decipher.final()]);
  } catch {
    throw new Error('Cannot decrypt backup: wrong key or the file was modified');
  }
}

module.exports = { encrypt, decrypt, isEncrypted };
