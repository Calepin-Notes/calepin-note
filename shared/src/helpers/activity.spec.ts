import { expect, test } from "vitest";
import {
  activityGrid,
  activityGridStart,
  activityLevel,
  activityLevels,
  activityStreaks,
  countByDay,
  dayOfWeek,
  localDayKey,
  shiftDay,
} from "./activity.js";

test("writes the calendar day of the device", () => {
  expect(localDayKey(new Date(2026, 11, 10, 23, 59))).toBe("2026-12-10");
  expect(localDayKey(new Date(2026, 0, 5, 0, 0))).toBe("2026-01-05");
});

test("shifts a day across months, years and leap days", () => {
  expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
  expect(shiftDay("2026-03-01", -1)).toBe("2026-02-28");
  expect(shiftDay("2028-03-01", -1)).toBe("2028-02-29");
  expect(shiftDay("2026-12-10", 0)).toBe("2026-12-10");
  expect(shiftDay("2026-12-10", -364)).toBe("2025-12-11");
});

test("gives the day of the week", () => {
  expect(dayOfWeek("2026-12-10")).toBe(4);
  expect(dayOfWeek("2026-12-13")).toBe(0);
});

test("adds up events per day with their weight", () => {
  const counts = countByDay([
    { at: new Date(2026, 11, 10, 9) },
    { at: new Date(2026, 11, 10, 18), count: 3 },
    { at: new Date(2026, 11, 9, 12) },
  ]);

  expect(counts.get("2026-12-10")).toBe(4);
  expect(counts.get("2026-12-09")).toBe(1);
  expect(countByDay([]).size).toBe(0);
});

test("builds week columns ending with the current week", () => {
  const counts = new Map([
    ["2026-12-10", 2],
    ["2026-12-01", 1],
  ]);

  const grid = activityGrid(counts, { today: "2026-12-10", weeks: 2, weekStart: 1 });

  expect(grid).toHaveLength(2);
  expect(grid[0]?.map((cell) => cell.day)).toEqual([
    "2026-11-30",
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
    "2026-12-06",
  ]);
  expect(grid[0]?.[1]?.count).toBe(1);
  expect(grid[1]?.[3]).toEqual({ day: "2026-12-10", count: 2, future: false });
  expect(grid[1]?.[4]).toEqual({ day: "2026-12-11", count: 0, future: true });
});

test("starts weeks on Sunday when asked", () => {
  const options = { today: "2026-12-10", weeks: 52, weekStart: 0 };

  const grid = activityGrid(new Map(), options);

  expect(grid).toHaveLength(52);
  expect(grid[51]?.[0]?.day).toBe("2026-12-06");
  expect(grid[0]?.[0]?.day).toBe(activityGridStart(options));
  expect(dayOfWeek(activityGridStart(options))).toBe(0);
});

test("counts the current and the longest streak", () => {
  const counts = new Map([
    ["2026-12-01", 1],
    ["2026-12-02", 1],
    ["2026-12-03", 4],
    ["2026-12-04", 1],
    ["2026-12-09", 1],
    ["2026-12-10", 2],
  ]);

  expect(activityStreaks(counts, { from: "2026-01-01", today: "2026-12-10" })).toEqual({
    current: 2,
    longest: 4,
  });
});

test("keeps the current streak alive when today has no activity yet", () => {
  const counts = new Map([
    ["2026-12-08", 1],
    ["2026-12-09", 1],
  ]);

  expect(activityStreaks(counts, { from: "2026-01-01", today: "2026-12-10" }).current).toBe(2);
});

test("ends the current streak after a full day without activity", () => {
  const counts = new Map([["2026-12-08", 1]]);

  expect(activityStreaks(counts, { from: "2026-01-01", today: "2026-12-10" })).toEqual({
    current: 0,
    longest: 1,
  });
});

test("ignores days outside the range and days counted zero", () => {
  const counts = new Map([
    ["2025-12-30", 1],
    ["2025-12-31", 1],
    ["2026-01-01", 1],
    ["2026-01-02", 0],
    ["2026-12-11", 5],
  ]);

  expect(activityStreaks(counts, { from: "2026-01-01", today: "2026-12-10" })).toEqual({
    current: 0,
    longest: 1,
  });
});

test("returns zero streaks without activity", () => {
  expect(activityStreaks(new Map(), { from: "2026-01-01", today: "2026-12-10" })).toEqual({
    current: 0,
    longest: 0,
  });
});

test("maps counts to intensity levels relative to the busiest day", () => {
  expect(activityLevel(0, 10)).toBe(0);
  expect(activityLevel(1, 10)).toBe(1);
  expect(activityLevel(5, 10)).toBe(2);
  expect(activityLevel(10, 10)).toBe(activityLevels - 1);
  expect(activityLevel(12, 10)).toBe(activityLevels - 1);
  expect(activityLevel(1, 1)).toBe(activityLevels - 1);
  expect(activityLevel(3, 0)).toBe(0);
});
