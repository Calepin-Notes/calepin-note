import { expect, test, vi } from "vitest";
import {
  formatDate,
  formatDayStamp,
  formatIsoDay,
  formatRelativeDate,
  isTimeZone,
  zonedParts,
} from "./date_format.js";

const iso = "2026-12-08T14:05:00.000Z";

test("formats a date in the requested locale", () => {
  expect(formatDate(iso, "en")).toContain("2026");
  expect(formatDate(iso, "fr")).toMatch(/déc/);
  expect(formatDate(iso, "en")).toMatch(/Dec/);
});

test("supports several styles", () => {
  expect(formatDate(iso, "fr", "short")).toMatch(/\d{2}\/\d{2}\/2026/);
  expect(formatDate(iso, "en", "dateTime").length).toBeGreaterThan(
    formatDate(iso, "en").length,
  );
});

test("formats the time, the weekday and the month name", () => {
  const local = new Date(2026, 11, 8, 14, 5).toISOString();
  expect(formatDate(local, "fr", "time")).toBe("14:05");
  expect(formatDate(local, "en", "weekday")).toBe("Tuesday");
  expect(formatDate(local, "fr", "month")).toBe("décembre");
});

test("formats the long date, the short weekday and the short month", () => {
  const local = new Date(2026, 11, 8, 14, 5).toISOString();
  expect(formatDate(local, "en", "dateLong")).toBe("December 8, 2026");
  expect(formatDate(local, "fr", "dateLong")).toBe("8 décembre 2026");
  expect(formatDate(local, "en", "weekdayShort")).toBe("Tue");
  expect(formatDate(local, "fr", "weekdayShort")).toBe("mar.");
  expect(formatDate(local, "en", "monthShort")).toBe("Dec");
  expect(formatDate(local, "fr", "monthShort")).toBe("déc.");
});

test("returns an empty string for an invalid date", () => {
  expect(formatDate("nope", "en")).toBe("");
});

test("builds a DD/MM/YYYY stamp", () => {
  expect(formatDayStamp("2026-03-04T10:00:00")).toBe("04/03/2026");
});

test("formats a local calendar day as YYYY-MM-DD with padding", () => {
  expect(formatIsoDay(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  expect(formatIsoDay(new Date(2026, 11, 8))).toBe("2026-12-08");
});

test("formats a moment in the requested time zone", () => {
  const iso = "2026-12-08T23:30:00Z";

  expect(formatDate(iso, "en", "date", "UTC")).toBe("Dec 8, 2026");
  expect(formatDate(iso, "en", "date", "Asia/Tokyo")).toBe("Dec 9, 2026");
});

test("builds a formatter once per locale, style and time zone", () => {
  const built = vi.spyOn(Intl, "DateTimeFormat");
  const other = "2026-12-09T08:00:00Z";

  formatDate(iso, "en", "short", "Europe/Paris");
  formatDate(other, "en", "short", "Europe/Paris");
  formatDate(other, "fr", "short", "Europe/Paris");

  expect(built).toHaveBeenCalledTimes(2);
  expect(formatDate(other, "en", "short", "Europe/Paris")).toBe("12/9/26");
  built.mockRestore();
});

test("accepts known IANA time zones and rejects anything else", () => {
  expect(isTimeZone("Europe/Paris")).toBe(true);
  expect(isTimeZone("UTC")).toBe(true);
  expect(isTimeZone("Mars/Olympus")).toBe(false);
  expect(isTimeZone("")).toBe(false);
  expect(isTimeZone(42)).toBe(false);
  expect(isTimeZone("A".repeat(65))).toBe(false);
});

test("splits a moment into figures of the requested time zone", () => {
  const date = new Date("2026-12-08T23:30:05Z");

  expect(zonedParts(date, "America/New_York")).toEqual({
    year: 2026,
    month: 12,
    day: 8,
    hour: 18,
    minute: 30,
    second: 5,
  });
  expect(zonedParts(date, "Asia/Tokyo")).toMatchObject({ day: 9, hour: 8 });
});

test("reads midnight as hour 0 in a time zone", () => {
  expect(zonedParts(new Date("2026-12-08T00:00:00Z"), "UTC").hour).toBe(0);
});

test("uses the device's figures without a time zone", () => {
  const date = new Date(2026, 0, 2, 3, 4, 5);

  expect(zonedParts(date)).toEqual({
    year: 2026,
    month: 1,
    day: 2,
    hour: 3,
    minute: 4,
    second: 5,
  });
});

const relativeNow = Date.parse("2026-12-08T14:05:00.000Z");
const ago = (seconds: number) =>
  new Date(relativeNow - seconds * 1000).toISOString();

test("reads 'now' under a minute, and for a date ahead of the clock", () => {
  expect(formatRelativeDate(ago(30), "en", relativeNow)).toBe("now");
  expect(formatRelativeDate(ago(30), "fr", relativeNow)).toBe("maintenant");
  expect(formatRelativeDate(ago(-600), "en", relativeNow)).toBe("now");
});

test("counts minutes, hours and days in the requested locale", () => {
  expect(formatRelativeDate(ago(3 * 60), "en", relativeNow)).toBe("3 min. ago");
  // French puts a no-break space before the unit.
  expect(formatRelativeDate(ago(3 * 60), "fr", relativeNow)).toMatch(
    /^il y a 3\smin$/,
  );
  expect(formatRelativeDate(ago(59 * 60 + 59), "en", relativeNow)).toBe(
    "59 min. ago",
  );
  expect(formatRelativeDate(ago(2 * 3600), "en", relativeNow)).toBe(
    "2 hr. ago",
  );
  expect(formatRelativeDate(ago(86_400), "en", relativeNow)).toBe("yesterday");
  expect(formatRelativeDate(ago(6 * 86_400), "en", relativeNow)).toBe(
    "6 days ago",
  );
});

test("gives the calendar date from a week on", () => {
  const old = ago(7 * 86_400);
  expect(formatRelativeDate(old, "en", relativeNow, "UTC")).toBe(
    formatDate(old, "en", "date", "UTC"),
  );
});

test("returns an empty string for an invalid relative date", () => {
  expect(formatRelativeDate("nope", "en", relativeNow)).toBe("");
});
