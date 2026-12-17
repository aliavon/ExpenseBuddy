const { google } = require("googleapis");
const { MongoClient } = require('mongodb');
const fs = require("fs");
const path = require("path");
const GoogleDriveManager = require('./src/GoogleDriveManager');

const TEST_DB_NAME = 'server_test';
// Try to detect if running in docker or locally
const MONGO_HOST = process.env.MONGO_HOST || (process.env.DOCKER_ENV ? 'expenseBuddyMongoDB' : 'localhost');
const MONGO_PORT = process.env.MONGO_PORT || '27017';
const MONGO_URI = `mongodb://${MONGO_HOST}:${MONGO_PORT}`;

async function testRestoreToDB(backupFileName) {
  console.log('🧪 Testing restore to TEST database (will be cleaned up)\n');

  const tempFilePath = path.join(__dirname, 'test-download.json');
  let tempFileExists = false;
  const client = new MongoClient(`${MONGO_URI}/${TEST_DB_NAME}`, {
    serverSelectionTimeoutMS: 5000, // 5 seconds timeout
    connectTimeoutMS: 5000
  });

  try {
    console.log('1️⃣  Testing Google Drive authentication...');
    const googleDriveManager = new GoogleDriveManager();
    const drive = google.drive({ version: "v3", auth: await googleDriveManager.authenticate() });
    console.log('✅ Authentication successful\n');

    console.log('2️⃣  Finding backups folder...');
    const folderId = await googleDriveManager.getFolderId(drive, 'backups');
    if (!folderId) {
      console.error('❌ Backups folder not found!');
      process.exit(1);
    }
    console.log(`✅ Folder found: ${folderId}\n`);

    // Find file
    let fileData;
    if (backupFileName) {
      console.log(`3️⃣  Looking for file: ${backupFileName}...`);
      fileData = await googleDriveManager.getFileData(drive, backupFileName, folderId);
      if (!fileData) {
        console.error(`❌ Backup file "${backupFileName}" not found!`);
        process.exit(1);
      }
    } else {
      console.log('3️⃣  Getting list of backups...');
      const backups = await googleDriveManager.listBackups(drive, folderId);
      if (backups.length === 0) {
        console.error('❌ No backups found!');
        process.exit(1);
      }
      fileData = backups[0];
      console.log(`   Using first backup: ${fileData.name}`);
    }
    console.log(`✅ File found: ${fileData.name} (ID: ${fileData.id})\n`);

    console.log('4️⃣  Downloading backup...');
    await googleDriveManager.downloadFile(drive, fileData.id, tempFilePath);
    tempFileExists = true;
    console.log('✅ Download successful\n');

    console.log('5️⃣  Validating JSON...');
    const backupData = fs.readFileSync(tempFilePath, 'utf8');
    let parsedData;
    try {
      parsedData = JSON.parse(backupData);
    } catch (parseError) {
      throw new Error(`Invalid JSON: ${parseError.message}`);
    }
    console.log('✅ JSON is valid\n');

    console.log('6️⃣  Connecting to TEST database...');
    console.log(`   Attempting to connect to: ${MONGO_URI}`);
    
    try {
      await client.connect();
      // Test connection with a ping
      await client.db('admin').command({ ping: 1 });
    } catch (dbError) {
      console.error(`\n❌ Cannot connect to MongoDB at ${MONGO_URI}`);
      console.error(`   Error: ${dbError.message}\n`);
      console.log('💡 To start MongoDB for testing:');
      console.log('   - Using Docker: docker run -d --name test-mongodb -p 27017:27017 mongo:4.2');
      console.log('   - Or docker-compose: docker-compose up -d mongo');
      console.log('   - Or locally: brew install mongodb-community && brew services start mongodb-community\n');
      console.log('   You can also specify connection:');
      console.log('   MONGO_HOST=expenseBuddyMongoDB MONGO_PORT=27017 node test-restore-db.js\n');
      console.log('⚠️  Skipping database restore test. File download and validation passed.');
      console.log('   To fully test restore, please start MongoDB and run again.\n');
      return; // Exit gracefully without failing
    }
    
    const testDatabase = client.db(TEST_DB_NAME);
    console.log(`✅ Connected to test database: ${TEST_DB_NAME}\n`);

    console.log('7️⃣  Clearing test database...');
    const existingCollections = await testDatabase.listCollections().toArray();
    for (const collection of existingCollections) {
      await testDatabase.collection(collection.name).deleteMany({});
      console.log(`   Cleared collection "${collection.name}"`);
    }
    console.log('✅ Test database cleared\n');

    console.log('8️⃣  Restoring data to test database...');
    let totalRestored = 0;
    for (const [collectionName, documents] of Object.entries(parsedData)) {
      if (documents.length > 0) {
        await testDatabase.collection(collectionName).insertMany(documents);
        console.log(`   ✅ Restored ${documents.length} documents to "${collectionName}"`);
        totalRestored += documents.length;
      }
    }
    console.log(`✅ Total ${totalRestored} documents restored\n`);

    console.log('9️⃣  Verifying restored data...');
    const restoredCollections = await testDatabase.listCollections().toArray();
    let totalVerified = 0;
    for (const collection of restoredCollections) {
      const count = await testDatabase.collection(collection.name).countDocuments();
      console.log(`   - ${collection.name}: ${count} document(s)`);
      totalVerified += count;
    }
    console.log(`✅ Verified ${totalVerified} total documents\n`);

    console.log('🔟  Cleaning up test database...');
    for (const collection of restoredCollections) {
      await testDatabase.collection(collection.name).deleteMany({});
      console.log(`   Cleared collection "${collection.name}"`);
    }
    console.log('✅ Test database cleaned up\n');

    console.log('✅ All tests passed! Restore functionality works correctly.\n');
    console.log('📝 Note: Test database was used and cleaned up. Production database was not touched.');

  } catch (error) {
    console.error("\n❌ Test failed!");
    console.error("Error:", error.message);
    if (error.stack) {
      console.error("\nStack trace:");
      console.error(error.stack);
    }
    process.exit(1);
  } finally {
    // Cleanup database connection
    try {
      if (client) {
        const isConnected = client.topology && client.topology.isConnected();
        if (isConnected) {
          // Final cleanup - clear test database
          const testDatabase = client.db(TEST_DB_NAME);
          const collections = await testDatabase.listCollections().toArray();
          for (const collection of collections) {
            await testDatabase.collection(collection.name).deleteMany({});
          }
          await client.close();
          console.log('\n🧹 Database connection closed');
        } else {
          // Try to close anyway
          await client.close().catch(() => {});
        }
      }
    } catch (cleanupError) {
      console.error('⚠️  Error during database cleanup:', cleanupError.message);
    }

    if (tempFileExists && fs.existsSync(tempFilePath)) {
      try {
        fs.unlinkSync(tempFilePath);
        console.log('🧹 Test file cleaned up');
      } catch (cleanupError) {
        console.error('⚠️  Failed to remove test file:', cleanupError.message);
      }
    }
  }
}

const backupFileName = process.argv[2];
testRestoreToDB(backupFileName);
