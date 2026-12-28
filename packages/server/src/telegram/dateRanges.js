const DEFAULT_TIME_ZONE = "Europe/Warsaw";

function getTimeZoneOffsetMs(instant, timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const asUtc = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(map.hour),
    Number(map.minute),
    Number(map.second)
  );
  return asUtc - instant.getTime();
}

function zonedCalendarDate(instant, timeZone) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant);
}

function addCalendarDays(isoDate, days) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  const nextYear = utc.getUTCFullYear();
  const nextMonth = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const nextDay = String(utc.getUTCDate()).padStart(2, "0");
  return `${nextYear}-${nextMonth}-${nextDay}`;
}

function startOfZonedDay(isoDate, timeZone) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const utcGuess = Date.UTC(year, month - 1, day, 0, 0, 0);
  const offset = getTimeZoneOffsetMs(new Date(utcGuess), timeZone);
  return new Date(utcGuess - offset);
}

function dayRange(isoDate, timeZone) {
  const start = startOfZonedDay(isoDate, timeZone);
  const end = new Date(
    startOfZonedDay(addCalendarDays(isoDate, 1), timeZone).getTime() - 1
  );
  return { start, end };
}

function monthRangeFromDay(isoDate, timeZone) {
  const [year, month] = isoDate.split("-").map(Number);
  const startIso = `${year}-${String(month).padStart(2, "0")}-01`;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const nextStart = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
  const start = startOfZonedDay(startIso, timeZone);
  const end = new Date(startOfZonedDay(nextStart, timeZone).getTime() - 1);
  return { start, end };
}

function lastMonthRange(isoDate, timeZone) {
  const [year, month] = isoDate.split("-").map(Number);
  const lastMonth = month === 1 ? 12 : month - 1;
  const lastYear = month === 1 ? year - 1 : year;
  return monthRangeFromDay(
    `${lastYear}-${String(lastMonth).padStart(2, "0")}-01`,
    timeZone
  );
}

function snapshotRanges(now = new Date(), timeZone = DEFAULT_TIME_ZONE) {
  const todayIso = zonedCalendarDate(now, timeZone);
  const yesterdayIso = addCalendarDays(todayIso, -1);
  return {
    todayIso,
    yesterdayIso,
    today: dayRange(todayIso, timeZone),
    thisMonth: monthRangeFromDay(todayIso, timeZone),
    lastMonth: lastMonthRange(todayIso, timeZone),
  };
}

module.exports = {
  DEFAULT_TIME_ZONE,
  zonedCalendarDate,
  addCalendarDays,
  dayRange,
  monthRangeFromDay,
  lastMonthRange,
  snapshotRanges,
  startOfZonedDay,
};
