const {
  snapshotRanges,
  addCalendarDays,
  zonedCalendarDate,
} = require("../dateRanges");

describe("dateRanges", () => {
  it("uses calendar days in the family timezone", () => {
    const now = new Date("2026-08-20T10:00:00.000Z");
    const ranges = snapshotRanges(now, "Europe/Warsaw");
    expect(ranges.todayIso).toBe("2026-08-20");
    expect(ranges.yesterdayIso).toBe("2026-08-19");
    expect(zonedCalendarDate(now, "Europe/Warsaw")).toBe("2026-08-20");
    expect(addCalendarDays("2026-08-01", -1)).toBe("2026-07-31");
    expect(ranges.thisMonth.start).toBeInstanceOf(Date);
    expect(ranges.lastMonth.end.getTime()).toBeLessThan(
      ranges.thisMonth.start.getTime()
    );
  });
});
