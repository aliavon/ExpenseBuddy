const test = require('node:test');
const assert = require('node:assert');
const GoogleDriveManager = require('../src/GoogleDriveManager');
const { createFakeDrive, folder } = require('./helpers/fakeDrive');

function managerWith(files) {
  const fake = createFakeDrive({ files });
  return { fake, manager: new GoogleDriveManager({ drive: fake.drive }) };
}

test('connect resolves the drive client and the folder id', async () => {
  const { fake, manager } = managerWith([folder('folder-1', 'backups')]);
  const result = await manager.connect({ driveFolder: 'backups' });
  assert.strictEqual(result.folderId, 'folder-1');
  assert.strictEqual(result.drive, fake.drive);
});

test('connect rejects with the folder name when the folder is missing', async () => {
  const { manager } = managerWith([folder('other', 'something-else')]);
  await assert.rejects(
    () => manager.connect({ driveFolder: 'backups' }),
    /"backups" not found/
  );
});

test('a configured folder id skips the name lookup', async () => {
  const { fake, manager } = managerWith([]);
  const result = await manager.connect({
    driveFolder: 'backups',
    driveFolderId: 'configured-id',
  });
  assert.strictEqual(result.folderId, 'configured-id');
  assert.strictEqual(fake.calls.list.length, 0);
});

test('a trashed folder or a plain file named like the folder is not picked', async () => {
  const { manager } = managerWith([
    folder('trashed-folder', 'backups', { trashed: true }),
    { id: 'plain-file', name: 'backups', mimeType: 'text/plain', parents: [] },
    folder('real-folder', 'backups', { createdTime: '2026-02-01T00:00:00.000Z' }),
  ]);
  const { folderId } = await manager.connect({ driveFolder: 'backups' });
  assert.strictEqual(folderId, 'real-folder');
});

test('only a trashed or non-folder match leaves the folder missing', async () => {
  const { manager } = managerWith([
    folder('trashed-folder', 'backups', { trashed: true }),
    { id: 'plain-file', name: 'backups', mimeType: 'text/plain', parents: [] },
  ]);
  await assert.rejects(() => manager.connect({ driveFolder: 'backups' }), /not found/);
});

test('a trashed file with the same name does not count as an existing backup', async () => {
  const { manager, fake } = managerWith([
    folder('f', 'backups'),
    { id: 'old', name: 'abc.json', parents: ['f'], trashed: true },
  ]);
  assert.strictEqual(await manager.getFileData(fake.drive, 'abc.json', 'f'), undefined);
});

test('a live file with the name is found inside its folder only', async () => {
  const { manager, fake } = managerWith([
    folder('f', 'backups'),
    { id: 'live', name: 'abc.json', parents: ['f'] },
    { id: 'elsewhere', name: 'abc.json', parents: ['other-folder'] },
  ]);
  const found = await manager.getFileData(fake.drive, 'abc.json', 'f');
  assert.strictEqual(found.id, 'live');
});

test('a name with a single quote or backslash does not break the query', async () => {
  const { manager, fake } = managerWith([
    folder('f', "Tom's backups"),
    { id: 'quoted', name: "it's\\odd.json", parents: ['f'] },
  ]);
  const { folderId } = await manager.connect({ driveFolder: "Tom's backups" });
  assert.strictEqual(folderId, 'f');
  const found = await manager.getFileData(fake.drive, "it's\\odd.json", 'f');
  assert.strictEqual(found.id, 'quoted');
});

test('listBackups hides trashed files and sorts newest first', async () => {
  const { manager, fake } = managerWith([
    folder('f', 'backups'),
    { id: 'a', name: 'a.json', parents: ['f'], createdTime: '2026-03-01T00:00:00.000Z' },
    { id: 'b', name: 'b.json', parents: ['f'], createdTime: '2026-04-01T00:00:00.000Z' },
    { id: 'c', name: 'c.json', parents: ['f'], createdTime: '2026-05-01T00:00:00.000Z', trashed: true },
  ]);
  const listed = await manager.listBackups(fake.drive, 'f');
  assert.deepStrictEqual(listed.map((file) => file.id), ['b', 'a']);
});
