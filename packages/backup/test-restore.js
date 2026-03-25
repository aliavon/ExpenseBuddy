const { google } = require("googleapis");
const fs = require("fs");
const path = require("path");
const GoogleDriveManager = require('./src/GoogleDriveManager');

async function testRestore(backupFileName) {
  console.log('🧪 Testing restore functionality (NON-DESTRUCTIVE)\n');

  const tempFilePath = path.join(__dirname, 'test-download.json');
  let tempFileExists = false;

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

    console.log('3️⃣  Getting list of backups...');
    const backups = await googleDriveManager.listBackups(drive, folderId);
    if (backups.length === 0) {
      console.error('❌ No backups found!');
      process.exit(1);
    }
    console.log(`✅ Found ${backups.length} backup(s)\n`);

    // Use provided filename or first backup
    let fileData;
    if (backupFileName) {
      console.log(`4️⃣  Looking for file: ${backupFileName}...`);
      fileData = await googleDriveManager.getFileData(drive, backupFileName, folderId);
      if (!fileData) {
        console.error(`❌ Backup file "${backupFileName}" not found!`);
        console.log('\nAvailable backups:');
        backups.slice(0, 5).forEach((b, i) => console.log(`   ${i + 1}. ${b.name}`));
        process.exit(1);
      }
    } else {
      console.log(`4️⃣  Using first backup: ${backups[0].name}...`);
      fileData = backups[0];
    }
    console.log(`✅ File found: ${fileData.name} (ID: ${fileData.id})\n`);

    console.log('5️⃣  Testing download...');
    await googleDriveManager.downloadFile(drive, fileData.id, tempFilePath);
    tempFileExists = true;
    
    if (!fs.existsSync(tempFilePath)) {
      throw new Error('Downloaded file does not exist!');
    }
    
    const fileStats = fs.statSync(tempFilePath);
    console.log(`✅ Download successful (${(fileStats.size / 1024).toFixed(2)} KB)\n`);

    console.log('6️⃣  Validating JSON...');
    const backupData = fs.readFileSync(tempFilePath, 'utf8');
    let parsedData;
    try {
      parsedData = JSON.parse(backupData);
    } catch (parseError) {
      throw new Error(`Invalid JSON: ${parseError.message}`);
    }
    console.log('✅ JSON is valid\n');

    console.log('7️⃣  Analyzing backup structure...');
    const collections = Object.keys(parsedData);
    const totalDocs = Object.values(parsedData).reduce((sum, docs) => sum + docs.length, 0);
    console.log(`   Collections: ${collections.length}`);
    collections.forEach(col => {
      const count = parsedData[col].length;
      console.log(`   - ${col}: ${count} document(s)`);
    });
    console.log(`   Total documents: ${totalDocs}\n`);

    console.log('✅ All tests passed! Restore functionality should work correctly.\n');
    console.log('📝 Note: This was a NON-DESTRUCTIVE test. No database changes were made.');

  } catch (error) {
    console.error("\n❌ Test failed!");
    console.error("Error:", error.message);
    if (error.stack) {
      console.error("\nStack trace:");
      console.error(error.stack);
    }
    process.exit(1);
  } finally {
    // Cleanup
    if (tempFileExists && fs.existsSync(tempFilePath)) {
      try {
        fs.unlinkSync(tempFilePath);
        console.log('\n🧹 Test file cleaned up');
      } catch (cleanupError) {
        console.error('⚠️  Failed to remove test file:', cleanupError.message);
      }
    }
  }
}

const backupFileName = process.argv[2];
testRestore(backupFileName);
