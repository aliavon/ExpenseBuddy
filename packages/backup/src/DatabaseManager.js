const { MongoClient, ObjectId, BSON } = require('mongodb');
const { getConfig } = require('./config');

const { EJSON } = BSON;

const OBJECT_ID_HEX = /^[a-fA-F0-9]{24}$/;
const ISO_DATE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})?$/;

function isObjectIdKey(key) {
  if (!key || typeof key !== 'string') return false;
  return key === '_id' || key === 'id' || /Id$/.test(key) || key.endsWith('_id');
}

function isDateKey(key) {
  if (!key || typeof key !== 'string') return false;
  return (
    key === 'date' ||
    /(?:At|Date|Expires|Until|On)$/.test(key) ||
    key.endsWith('_at') ||
    key.endsWith('_date')
  );
}

function isObjectIdString(value) {
  return (
    typeof value === 'string' &&
    OBJECT_ID_HEX.test(value) &&
    ObjectId.isValid(value)
  );
}

/**
 * Revive BSON types lost by JSON.stringify / legacy backups,
 * and Extended JSON ($oid / $date) shapes.
 */
function reviveValue(value, key) {
  if (value == null) return value;

  if (typeof value === 'object') {
    if (value instanceof ObjectId || value instanceof Date) return value;

    // Extended JSON
    if (typeof value.$oid === 'string') return new ObjectId(value.$oid);
    if (value.$date != null) {
      return new Date(
        typeof value.$date === 'object' && value.$date.$numberLong
          ? Number(value.$date.$numberLong)
          : value.$date
      );
    }
    if (typeof value.$numberLong === 'string') return Number(value.$numberLong);
    if (typeof value.$numberInt === 'string') return Number(value.$numberInt);
    if (typeof value.$numberDouble === 'string') return Number(value.$numberDouble);

    if (Array.isArray(value)) {
      return value.map((item) => reviveValue(item, key));
    }

    const revived = {};
    for (const [childKey, childValue] of Object.entries(value)) {
      revived[childKey] = reviveValue(childValue, childKey);
    }
    return revived;
  }

  if (isObjectIdKey(key) && isObjectIdString(value)) {
    return new ObjectId(value);
  }

  if (isDateKey(key) && typeof value === 'string' && ISO_DATE.test(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date;
  }

  return value;
}

function reviveDocuments(documents) {
  return documents.map((doc) => reviveValue(doc, null));
}

function parseBackupPayload(backupData) {
  const raw = typeof backupData === 'string' ? backupData : JSON.stringify(backupData);

  if (!raw || !raw.trim()) {
    throw new Error('Backup payload is empty');
  }

  // Legacy backups are plain JSON; new ones are Extended JSON. Both work via JSON + revive.
  let data;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    try {
      data = EJSON.parse(raw, { relaxed: false });
    } catch {
      throw new Error(`Invalid backup JSON: ${error.message}`);
    }
  }

  const revived = {};
  for (const [collectionName, documents] of Object.entries(data)) {
    revived[collectionName] = Array.isArray(documents)
      ? reviveDocuments(documents)
      : documents;
  }
  return revived;
}

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

// Finds a key that starts with `$` in revived document data. Extended JSON wrappers
// ($oid, $date, ...) are gone after parseBackupPayload, so any `$` key left is an
// operator that would be stored as a field name or abused by a later query.
function findOperatorKey(value, location) {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const found = findOperatorKey(value[i], `${location}[${i}]`);
      if (found) return found;
    }
  } else if (isPlainObject(value)) {
    for (const [key, child] of Object.entries(value)) {
      if (key.startsWith('$')) return `${location}.${key}`;
      const found = findOperatorKey(child, `${location}.${key}`);
      if (found) return found;
    }
  }
  return null;
}

function validateBackupPayload(data) {
  if (!isPlainObject(data)) {
    throw new Error('Invalid backup: the top level must be an object of collections');
  }
  const names = Object.keys(data);
  if (names.length === 0) {
    throw new Error('Invalid backup: it contains no collections');
  }

  let documentCount = 0;
  for (const name of names) {
    if (name.startsWith('system.') || name.includes('$')) {
      throw new Error(`Invalid backup: collection name "${name}" is not allowed`);
    }
    const documents = data[name];
    if (!Array.isArray(documents)) {
      throw new Error(`Invalid backup: collection "${name}" is not an array of documents`);
    }
    documents.forEach((document, index) => {
      if (!isPlainObject(document)) {
        throw new Error(`Invalid backup: ${name}[${index}] is not a document`);
      }
      const operatorKey = findOperatorKey(document, `${name}[${index}]`);
      if (operatorKey) {
        throw new Error(`Invalid backup: ${operatorKey} is a key starting with "$"`);
      }
    });
    documentCount += documents.length;
  }

  if (documentCount === 0) {
    throw new Error('Invalid backup: it contains no documents');
  }
}

// { collection: documentCount } for a parsed payload.
function summarizeBackup(data) {
  return Object.fromEntries(
    Object.entries(data).map(([name, documents]) => [name, documents.length])
  );
}

class DatabaseManager {
  // Without options the connection settings come from the environment via getConfig,
  // which also requires the other backup variables.
  constructor({ mongoUri, databaseName, MongoClientImpl = MongoClient } = {}) {
    if (!mongoUri) {
      ({ mongoUri, databaseName } = getConfig());
    }
    this.MONGO_URI = mongoUri;
    this.databaseName = databaseName;
    this.MongoClientImpl = MongoClientImpl;
  }

  // Throws on any read error and on a database with no documents; an empty dump
  // must never be uploaded as a successful backup. allowEmpty is for the restore
  // safety dump, where an empty target database is a valid state to record.
  async getMongoData({ allowEmpty = false } = {}) {
    const backupData = {};
    let documentCount = 0;
    const client = new this.MongoClientImpl(this.MONGO_URI);

    try {
      await client.connect();
      const database = client.db(this.databaseName);
      const collections = await database.listCollections().toArray();

      for (const collection of collections) {
        const collectionName = collection.name;
        const data = await database.collection(collectionName).find({}).toArray();
        backupData[collectionName] = data;
        documentCount += data.length;
        console.log(`Collection "${collectionName}" extracted`);
      }
    } finally {
      await client.close();
    }

    if (documentCount === 0 && !allowEmpty) {
      throw new Error(
        `Empty export: database "${this.databaseName}" has no documents to back up`
      );
    }

    // Extended JSON keeps ObjectId / Date types across backup round-trips
    return EJSON.stringify(backupData, { relaxed: false });
  }

  // The payload is parsed and validated before the database is touched. Collections are
  // replaced one at a time with no transaction; when one fails, the error lists the
  // collections already replaced so the caller can point at a safety dump.
  async restoreFromBackup(backupData) {
    const data = parseBackupPayload(backupData);
    validateBackupPayload(data);

    const client = new this.MongoClientImpl(this.MONGO_URI);
    const replaced = [];
    let current = null;

    try {
      await client.connect();
      const database = client.db(this.databaseName);

      const existing = (await database.listCollections().toArray())
        .map((collection) => collection.name)
        .filter((name) => !name.startsWith('system.'));
      const names = [...new Set([...existing, ...Object.keys(data)])];

      for (const name of names) {
        current = name;
        await database.collection(name).deleteMany({});
        const documents = data[name];
        if (documents && documents.length > 0) {
          await database.collection(name).insertMany(documents);
          console.log(`Restored ${documents.length} documents to "${name}"`);
        } else {
          console.log(`Cleared collection "${name}"`);
        }
        replaced.push(name);
        current = null;
      }

      console.log('Database restoration completed!');
    } catch (error) {
      throw new RestoreError(error, current, replaced);
    } finally {
      await client.close();
    }
  }
}

class RestoreError extends Error {
  constructor(cause, failedCollection, replacedCollections) {
    const replaced = replacedCollections.length ? replacedCollections.join(', ') : 'none';
    super(
      `Restore failed${failedCollection ? ` in collection "${failedCollection}"` : ''}: ` +
        `${cause.message}. Collections already replaced: ${replaced}`
    );
    this.name = 'RestoreError';
    this.cause = cause;
    this.failedCollection = failedCollection;
    this.replacedCollections = replacedCollections;
  }
}

module.exports = DatabaseManager;
module.exports.reviveValue = reviveValue;
module.exports.parseBackupPayload = parseBackupPayload;
module.exports.validateBackupPayload = validateBackupPayload;
module.exports.summarizeBackup = summarizeBackup;
module.exports.RestoreError = RestoreError;
