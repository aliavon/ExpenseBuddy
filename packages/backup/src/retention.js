// Age tiers, newest first. A backup older than `months` calendar months falls into the
// next tier; `bucket` is the granularity at which only the last backup survives, null
// keeps everything.
const TIERS = [
  { months: 1, bucket: null },
  { months: 3, bucket: 'hour' },
  { months: 6, bucket: 'day' },
  { months: 12, bucket: 'week' },
  { months: Infinity, bucket: 'month' },
];

const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;
const WEEK_MS = 7 * DAY_MS;
// 1970-01-01 was a Thursday; the first Monday is 4 days later.
const FIRST_MONDAY_MS = 4 * DAY_MS;

// Calendar subtraction in UTC, clamped to the end of a shorter month (Mar 31 - 1 month = Feb 28).
function subtractMonths(date, months) {
  const result = new Date(date.getTime());
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() - months);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

// Monotonic in time, so every bucket is a contiguous run of a time-sorted list.
function bucketOf(granularity, ms) {
  switch (granularity) {
    case 'hour':
      return Math.floor(ms / HOUR_MS);
    case 'day':
      return Math.floor(ms / DAY_MS);
    case 'week':
      return Math.floor((ms - FIRST_MONDAY_MS) / WEEK_MS);
    case 'month': {
      const date = new Date(ms);
      return date.getUTCFullYear() * 12 + date.getUTCMonth();
    }
    default:
      throw new Error(`Unknown bucket granularity: ${granularity}`);
  }
}

// backups: [{ id, name, createdTime }]. Returns the backups to delete.
// A backup is deleted when a newer backup exists in its own bucket at the granularity of
// its age tier, so the last backup of every hour, day, week or month survives. The newest
// backup is never selected; entries with an unreadable createdTime are never selected.
// Pure: `now` is a parameter.
function selectBackupsToDelete(backups, now) {
  const nowDate = now instanceof Date ? now : new Date(now);
  const boundaries = TIERS.map((tier) =>
    tier.months === Infinity ? -Infinity : subtractMonths(nowDate, tier.months).getTime()
  );

  const dated = [];
  for (const backup of backups) {
    const ms = Date.parse(backup.createdTime);
    if (!Number.isNaN(ms)) dated.push({ backup, ms });
  }
  dated.sort((a, b) => a.ms - b.ms || compareText(a.backup, b.backup));

  const selected = [];
  for (let i = 0; i < dated.length - 1; i += 1) {
    const { backup, ms } = dated[i];
    // A tier's lower bound is exclusive: exactly one month old already belongs to the next tier.
    const tierIndex = boundaries.findIndex((boundary) => ms > boundary);
    const { bucket } = TIERS[tierIndex];
    if (bucket && bucketOf(bucket, ms) === bucketOf(bucket, dated[i + 1].ms)) {
      selected.push(backup);
    }
  }
  return selected;
}

function compareText(a, b) {
  const left = String(a.id ?? a.name);
  const right = String(b.id ?? b.name);
  return left < right ? -1 : left > right ? 1 : 0;
}

module.exports = { selectBackupsToDelete, subtractMonths, TIERS };
