import { expect, test } from "vitest";
import {
  compareAppVersions,
  isAppVersion,
  latestAppVersion,
  maxAppVersionLength,
} from "./app_version.js";

test.each(["0.0.1", "0.4.0", "12.34.56", "99999.99999.99999"])(
  "accepts %s",
  (version) => {
    expect(isAppVersion(version)).toBe(true);
    expect(version.length).toBeLessThanOrEqual(maxAppVersionLength);
  },
);

test.each([
  "",
  "v0.4.0",
  "0.4",
  "0.4.0-beta",
  "01.0.0",
  "1.0.0 ",
  "100000.0.0",
  4,
  null,
  undefined,
])("refuses %s", (value) => {
  expect(isAppVersion(value)).toBe(false);
});

test("compares versions as numbers, not as text", () => {
  expect(compareAppVersions("0.10.0", "0.9.9")).toBeGreaterThan(0);
  expect(compareAppVersions("0.4.1", "0.4.2")).toBeLessThan(0);
  expect(compareAppVersions("2.0.0", "1.99.99")).toBeGreaterThan(0);
  expect(compareAppVersions("0.4.0", "0.4.0")).toBe(0);
});

test("keeps the newer version, unknown ones aside", () => {
  expect(latestAppVersion("0.4.0", "0.10.0")).toBe("0.10.0");
  expect(latestAppVersion("0.10.0", "0.4.0")).toBe("0.10.0");
  expect(latestAppVersion(null, "0.4.0")).toBe("0.4.0");
  expect(latestAppVersion("0.4.0", null)).toBe("0.4.0");
  expect(latestAppVersion(null, null)).toBeNull();
});
