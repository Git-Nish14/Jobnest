import { describe, expect, it } from "vitest";
import { digestWindow } from "@/lib/email/digest-window";

describe("Monday 10 AM New York digest", () => {
  it.each([
    ["2026-12-07T15:00:00Z", "2026-11-30", "2026-12-07", "2026-W49"],
    ["2026-06-08T14:00:00Z", "2026-06-01", "2026-06-08", "2026-W23"],
    ["2027-01-04T15:59:00Z", "2026-12-28", "2027-01-04", "2026-W53"],
  ])("reports the complete previous Monday-Sunday week at %s", (instant, startDate, endDate, week) => {
    expect(digestWindow(new Date(instant), "America/New_York")).toMatchObject({ startDate, endDate, week });
  });
  it.each(["2026-12-07T14:59:00Z", "2026-12-07T16:00:00Z", "2026-06-08T15:00:00Z", "2026-12-08T15:00:00Z", "2026-12-06T15:00:00Z"])("rejects the inactive job or wrong weekday at %s", instant => {
    expect(digestWindow(new Date(instant), "UTC")).toBeNull();
  });
  it("uses local midnight boundaries through spring DST (167-hour week)", () => {
    const window = digestWindow(new Date("2026-03-09T14:00:00Z"), "America/New_York")!;
    expect(window.startAt).toBe("2026-03-02T05:00:00.000Z");
    expect(window.endAt).toBe("2026-03-09T04:00:00.000Z");
    expect((Date.parse(window.endAt) - Date.parse(window.startAt)) / 3600000).toBe(167);
  });
  it("uses local midnight boundaries through fall DST (169-hour week)", () => {
    const window = digestWindow(new Date("2026-11-02T15:00:00Z"), "America/New_York")!;
    expect(window.startAt).toBe("2026-10-26T04:00:00.000Z");
    expect(window.endAt).toBe("2026-11-02T05:00:00.000Z");
  });
  it("handles fractional offsets and invalid timezones", () => {
    const window = digestWindow(new Date("2026-12-07T15:00:00Z"), "Asia/Kathmandu")!;
    expect(window.startAt).toBe("2026-11-29T18:15:00.000Z");
    expect(window.endAt).toBe("2026-12-06T18:15:00.000Z");
    expect(digestWindow(new Date("2026-12-07T15:00:00Z"), "Invalid/Zone")).toBeNull();
  });
  it("selects exactly one Hobby job for every timezone in winter and summer, including minute 59", () => {
    for (const zone of [...Intl.supportedValuesOf("timeZone"), "UTC"]) {
      for (const month of [5, 11]) for (const minute of [0, 59]) {
        const windows = [14, 15].map(hour => digestWindow(new Date(Date.UTC(2026, month, 8 - (month === 11 ? 1 : 0), hour, minute)), zone));
        expect(windows.filter(Boolean), zone).toHaveLength(1);
        expect(windows.find(Boolean)?.startDate, zone).toBe(month === 5 ? "2026-06-01" : "2026-11-30");
      }
    }
  });
});
