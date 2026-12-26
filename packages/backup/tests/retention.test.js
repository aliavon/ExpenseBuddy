const test = require('node:test');
const assert = require('node:assert');
const { selectBackupsToDelete, subtractMonths } = require('../src/retention');

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;
const NOW = new Date('2026-12-26T12:30:00.000Z');

function backup(id, ms) {
  return { id: String(id), name: `${id}.json`, createdTime: new Date(ms).toISOString() };
}

function series(startMs, endMs, stepMs, prefix = 'b') {
  const result = [];
  for (let ms = startMs; ms <= endMs; ms += stepMs) {
    result.push(backup(`${prefix}${ms}`, ms));
  }
  return result;
}

function survivors(backups, now = NOW) {
  const deleted = new Set(selectBackupsToDelete(backups, now).map((b) => b.id));
  return backups.filter((b) => !deleted.has(b.id));
}

// Independent bucket keys (strings, ISO weeks by date arithmetic) to cross-check the
// numeric buckets in retention.js.
const BUCKET_KEYS = {
  hour: (iso) => iso.slice(0, 13),
  day: (iso) => iso.slice(0, 10),
  month: (iso) => iso.slice(0, 7),
  week: (iso) => {
    const day = new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
    const sinceMonday = (day.getUTCDay() + 6) % 7;
    return new Date(day.getTime() - sinceMonday * DAY).toISOString().slice(0, 10);
  },
};

function lastPerBucket(backups, granularity) {
  const last = new Map();
  for (const item of backups) {
    const key = BUCKET_KEYS[granularity](item.createdTime);
    const current = last.get(key);
    if (!current || Date.parse(item.createdTime) >= Date.parse(current.createdTime)) {
      last.set(key, item);
    }
  }
  return [...last.values()].map((b) => b.id).sort();
}

const ids = (list) => list.map((b) => b.id).sort();

test('nothing younger than a month is selected', () => {
  const end = NOW.getTime() - MIN;
  const backups = series(end - 2 * DAY, end, 5 * MIN);
  assert.strictEqual(backups.length > 500, true);
  assert.deepStrictEqual(selectBackupsToDelete(backups, NOW), []);
});

// Windows sit well inside one tier so only that tier's rule applies.
for (const [label, fromDays, toDays, granularity] of [
  ['1 to 3 months', 36, 85, 'hour'],
  ['3 to 6 months', 100, 170, 'day'],
  ['6 to 12 months', 200, 350, 'week'],
  ['older than a year', 400, 1500, 'month'],
]) {
  test(`${label}: exactly the last backup of each ${granularity} survives`, () => {
    const start = NOW.getTime() - toDays * DAY;
    const end = NOW.getTime() - fromDays * DAY;
    const step = granularity === 'month' ? 6 * 60 * MIN : 7 * MIN;
    const backups = series(start, end, step);

    assert.deepStrictEqual(ids(survivors(backups)), lastPerBucket(backups, granularity));
  });
}

// `later` is a younger backup in the same bucket of the coarser tier but a different
// bucket of the finer tier. A backup exactly on a boundary belongs to the coarser tier
// and is thinned because of `later`; one second younger is in the finer tier, where it
// is the last of its own bucket and survives.
for (const [months, coarser, offsetMs] of [
  [1, 'hour', 10 * MIN],
  [3, 'day', 120 * MIN],
  [6, 'week', DAY],
  [12, 'month', 3 * DAY],
]) {
  test(`boundary at ${months} month(s): exactly on it is thinned by ${coarser}, one second younger is not`, () => {
    const boundary = subtractMonths(NOW, months).getTime();
    const later = backup('later', boundary + offsetMs);
    assert.strictEqual(
      BUCKET_KEYS[coarser](new Date(boundary).toISOString()),
      BUCKET_KEYS[coarser](later.createdTime),
      'the test pair must share a bucket of the coarser tier'
    );

    assert.deepStrictEqual(
      ids(selectBackupsToDelete([backup('at', boundary), later], NOW)),
      ['at']
    );
    assert.deepStrictEqual(
      ids(selectBackupsToDelete([backup('younger', boundary + 1000), later], NOW)),
      []
    );
    assert.deepStrictEqual(
      ids(selectBackupsToDelete([backup('older', boundary - 1000), later], NOW)),
      ['older']
    );
  });
}

test('one second younger than 1 month keeps every backup of the hour', () => {
  const boundary = subtractMonths(NOW, 1).getTime();
  const pair = [backup('a', boundary + 1000), backup('b', boundary + 2000), backup('c', boundary + 3000)];
  assert.deepStrictEqual(selectBackupsToDelete(pair, NOW), []);
});

test('calendar months clamp to the end of a shorter month', () => {
  assert.strictEqual(
    subtractMonths(new Date('2026-03-31T10:00:00.000Z'), 1).toISOString(),
    '2026-02-28T10:00:00.000Z'
  );
  assert.strictEqual(
    subtractMonths(new Date('2026-01-15T10:00:00.000Z'), 12).toISOString(),
    '2025-01-15T10:00:00.000Z'
  );
});

test('the newest backup is never selected, even when it is very old', () => {
  const old = series(NOW.getTime() - 800 * DAY, NOW.getTime() - 799 * DAY, MIN);
  const newest = old[old.length - 1];
  assert.ok(!selectBackupsToDelete(old, NOW).some((b) => b.id === newest.id));
});

test('empty and single-element lists select nothing', () => {
  assert.deepStrictEqual(selectBackupsToDelete([], NOW), []);
  assert.deepStrictEqual(selectBackupsToDelete([backup('x', NOW.getTime() - 900 * DAY)], NOW), []);
});

test('entries with an unreadable or future createdTime are never selected', () => {
  const broken = { id: 'broken', name: 'broken.json', createdTime: 'not a date' };
  const missing = { id: 'missing', name: 'missing.json' };
  const future = backup('future', NOW.getTime() + 5 * DAY);
  const old = series(NOW.getTime() - 400 * DAY, NOW.getTime() - 399 * DAY, 30 * MIN);
  const deleted = ids(selectBackupsToDelete([broken, missing, future, ...old], NOW));
  assert.ok(!deleted.includes('broken'));
  assert.ok(!deleted.includes('missing'));
  assert.ok(!deleted.includes('future'));
});

test('applying the policy to its own survivors selects nothing', () => {
  let seed = 7;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const backups = [];
  for (let i = 0; i < 6000; i += 1) {
    backups.push(backup(`r${i}`, NOW.getTime() - Math.floor(random() * 3 * 365 * DAY)));
  }
  const once = survivors(backups);
  assert.ok(once.length < backups.length);
  assert.deepStrictEqual(selectBackupsToDelete(once, NOW), []);
});

test('the same result for any input order, with equal timestamps broken by id', () => {
  const t = NOW.getTime() - 40 * DAY;
  const backups = [backup('a', t), backup('b', t), backup('c', t), backup('d', t + 30 * MIN)];
  const forward = ids(selectBackupsToDelete(backups, NOW));
  const reversed = ids(selectBackupsToDelete([...backups].reverse(), NOW));
  assert.deepStrictEqual(forward, reversed);
});

test('ten years of backups every five minutes thin to the tier arithmetic and ignore input order', () => {
  const step = 5 * MIN;
  const end = NOW.getTime() - MIN;
  const start = end - 10 * 365 * DAY;
  const backups = series(start, end, step);
  assert.ok(backups.length > 1000000);

  // Fisher-Yates with a fixed seed so a failure is reproducible
  let seed = 42;
  const shuffled = [...backups];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    const j = seed % (i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const deleted = selectBackupsToDelete(backups, NOW);
  const deletedShuffled = selectBackupsToDelete(shuffled, NOW);
  const kept = backups.length - deleted.length;

  assert.ok(kept < 11000, `expected fewer than 11000 survivors, got ${kept}`);
  assert.ok(kept > 9000, `expected more than 9000 survivors (the last month alone), got ${kept}`);
  assert.deepStrictEqual(ids(deletedShuffled), ids(deleted));
});
