import { expect, test } from "vitest";
import { ZIP_MAX_DATE, ZIP_MIN_DATE, zipTimestamp } from "./zip_timestamp.js";

const now = new Date("2026-12-08T10:00:00.000Z");

test("keeps a date inside the ZIP range as is", () => {
  expect(zipTimestamp("2026-12-01T10:00:00.000Z", now).toISOString()).toBe(
    "2026-12-01T10:00:00.000Z",
  );
});

test("moves a 1970 date (reset device clock) up to 1980-01-01", () => {
  expect(zipTimestamp("1970-01-01T00:00:00.000Z", now)).toEqual(ZIP_MIN_DATE);
  expect(ZIP_MIN_DATE.getFullYear()).toBe(1980);
});

test("moves a date after 2099 down to the last day of 2099", () => {
  const date = zipTimestamp("2150-06-01T00:00:00.000Z", now);

  expect(date).toEqual(ZIP_MAX_DATE);
  expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([
    2099, 11, 31,
  ]);
});

test("falls back to now for an invalid or missing date", () => {
  expect(zipTimestamp("not a date", now)).toEqual(now);
  expect(zipTimestamp(undefined, now)).toEqual(now);
});

test("clamps the fallback too when the clock itself is out of range", () => {
  expect(zipTimestamp("not a date", new Date(0))).toEqual(ZIP_MIN_DATE);
});

test("returns a copy, never the shared bounds", () => {
  const date = zipTimestamp("1970-01-01T00:00:00.000Z", now);

  date.setFullYear(2000);

  expect(ZIP_MIN_DATE.getFullYear()).toBe(1980);
});
