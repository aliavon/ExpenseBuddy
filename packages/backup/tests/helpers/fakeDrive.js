const { Readable } = require('node:stream');

const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';

// Parses the subset of the Drive `q` language the backup package uses and throws
// on anything else, so a malformed or unescaped query fails a test instead of
// silently matching nothing.
function parseQuery(q) {
  const conditions = [];
  const token =
    /\s*(?:(name|mimeType) = '((?:[^'\\]|\\.)*)'|trashed = (true|false)|'((?:[^'\\]|\\.)*)' in parents)\s*/y;
  const unescape = (s) => s.replace(/\\(.)/g, '$1');
  let position = 0;

  while (position < q.length) {
    token.lastIndex = position;
    const match = token.exec(q);
    if (!match) throw new Error(`fakeDrive: unsupported query near "${q.slice(position)}"`);
    if (match[1]) conditions.push({ field: match[1], value: unescape(match[2]) });
    else if (match[3]) conditions.push({ field: 'trashed', value: match[3] === 'true' });
    else conditions.push({ field: 'parents', value: unescape(match[4]) });
    position = token.lastIndex;
    if (position < q.length) {
      if (!q.startsWith('and ', position)) {
        throw new Error(`fakeDrive: expected "and" at "${q.slice(position)}"`);
      }
      position += 4;
    }
  }
  return conditions;
}

function matches(file, conditions) {
  return conditions.every(({ field, value }) => {
    if (field === 'parents') return (file.parents || []).includes(value);
    if (field === 'trashed') return Boolean(file.trashed) === value;
    return file[field] === value;
  });
}

async function readAll(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

// In-memory stand-in for the googleapis drive v3 client: files.list (with paging),
// files.create, files.get (alt=media), files.update.
function createFakeDrive({ files = [], pageSize = 1000 } = {}) {
  const store = files.map((file) => ({ ...file }));
  const calls = { list: [], create: [], update: [], get: [] };
  let counter = 0;

  const drive = {
    files: {
      async list({ q, pageToken, pageSize: requestedSize } = {}) {
        calls.list.push(q);
        const conditions = parseQuery(q || '');
        const found = store
          .filter((file) => matches(file, conditions))
          .sort((a, b) => String(b.createdTime).localeCompare(String(a.createdTime)));
        const size = Math.min(requestedSize || pageSize, pageSize);
        const start = pageToken ? Number(pageToken) : 0;
        const page = found.slice(start, start + size);
        const next = start + size < found.length ? String(start + size) : undefined;
        return {
          data: {
            files: page.map(({ content, ...rest }) => ({
              ...rest,
              size: rest.size ?? (content ? String(content.length) : undefined),
            })),
            nextPageToken: next,
          },
        };
      },

      async create({ resource, media }) {
        const content = await readAll(media.body);
        counter += 1;
        const file = {
          id: `fake-${counter}`,
          name: resource.name,
          parents: resource.parents,
          mimeType: media.mimeType,
          createdTime: new Date().toISOString(),
          content,
        };
        store.push(file);
        calls.create.push({ name: file.name, content });
        return { data: { id: file.id } };
      },

      async get({ fileId }) {
        calls.get.push(fileId);
        const file = store.find((f) => f.id === fileId);
        if (!file) throw new Error(`fakeDrive: no file ${fileId}`);
        return { data: Readable.from([file.content || Buffer.alloc(0)]) };
      },

      async update({ fileId, requestBody }) {
        const file = store.find((f) => f.id === fileId);
        if (!file) throw new Error(`fakeDrive: no file ${fileId}`);
        Object.assign(file, requestBody);
        calls.update.push({ fileId, requestBody });
        return { data: { id: fileId } };
      },
    },
  };

  return { drive, store, calls };
}

function folder(id, name, extra = {}) {
  return { id, name, mimeType: FOLDER_MIME_TYPE, createdTime: '2026-01-01T00:00:00.000Z', ...extra };
}

module.exports = { createFakeDrive, folder, FOLDER_MIME_TYPE };
