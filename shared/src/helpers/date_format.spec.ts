import { expect, test } from "vitest";
import { formatDate, formatDayStamp, formatIsoDay } from "./date_format.js";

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
