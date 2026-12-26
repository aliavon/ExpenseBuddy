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
  // must never be uploaded as a successful backup.
  async getMongoData() {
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

    if (documentCount === 0) {
      throw new Error(
        `Empty export: database "${this.databaseName}" has no documents to back up`
      );
    }

    // Extended JSON keeps ObjectId / Date types across backup round-trips
    return EJSON.stringify(backupData, { relaxed: false });
  }

  async restoreFromBackup(backupData) {
    const client = new this.MongoClientImpl(this.MONGO_URI);
    const data = parseBackupPayload(backupData);

    try {
      await client.connect();
      const database = client.db(this.databaseName);

      const existingCollections = await database.listCollections().toArray();
      for (const collection of existingCollections) {
        await database.collection(collection.name).deleteMany({});
        console.log(`Cleared collection "${collection.name}"`);
      }

      for (const [collectionName, documents] of Object.entries(data)) {
        if (Array.isArray(documents) && documents.length > 0) {
          await database.collection(collectionName).insertMany(documents);
          console.log(
            `Restored ${documents.length} documents to "${collectionName}"`
          );
        }
      }

      console.log('Database restoration completed!');
    } catch (error) {
      console.error('Error restoring database:', error);
      throw error;
    } finally {
      await client.close();
    }
  }
}

module.exports = DatabaseManager;
module.exports.reviveValue = reviveValue;
module.exports.parseBackupPayload = parseBackupPayload;
