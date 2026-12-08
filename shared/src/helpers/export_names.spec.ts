import { expect, test } from "vitest";
import {
  claimName,
  fileNameKey,
  maxFileNameBytes,
  safeFileName,
  truncateUtf8,
  untitledFileName,
  utf8Size,
} from "./export_names.js";

test("keeps an ordinary title", () => {
  expect(safeFileName("Meeting notes — été")).toBe("Meeting notes — été");
});

test("replaces characters forbidden on Windows or Unix", () => {
  expect(safeFileName('a/b\\c:d*e?f"g<h>i|j')).toBe("a-b-c-d-e-f-g-h-i-j");
});

test("turns control characters and line breaks into single spaces", () => {
  expect(safeFileName("one\ntwo\t\u0000three")).toBe("one two three");
});

test("trims spaces and dots at both ends", () => {
  expect(safeFileName("  .hidden title.. ")).toBe("hidden title");
});

test("falls back for an empty or unusable title", () => {
  expect(safeFileName("")).toBe(untitledFileName);
  expect(safeFileName(" ... ")).toBe("untitled");
  expect(safeFileName("", "notebook")).toBe("notebook");
});

test("suffixes Windows device names, with or without an extension-like dot", () => {
  expect(safeFileName("CON")).toBe("CON_");
  expect(safeFileName("lpt1")).toBe("lpt1_");
  expect(safeFileName("nul.txt")).toBe("nul.txt_");
  expect(safeFileName("Console")).toBe("Console");
});

test("caps the length in UTF-8 bytes without splitting a character", () => {
  const name = safeFileName("é".repeat(200));
  expect(new TextEncoder().encode(name).length).toBeLessThanOrEqual(
    maxFileNameBytes,
  );
  expect(name).toBe("é".repeat(maxFileNameBytes / 2));
});

test("truncates by bytes on character boundaries", () => {
  expect(truncateUtf8("a🎉b", 4)).toBe("a");
  expect(truncateUtf8("a🎉b", 5)).toBe("a🎉");
  expect(truncateUtf8("short", 10)).toBe("short");
});

test("normalizes to NFC", () => {
  expect(safeFileName("été")).toBe("été");
});

test("compares names without case", () => {
  expect(fileNameKey("Été.MD")).toBe(fileNameKey("été.md"));
});

test("numbers duplicates in a folder, case-insensitively", () => {
  const taken = new Set<string>();
  expect(claimName(taken, "Title", ".md")).toBe("Title.md");
  expect(claimName(taken, "title", ".md")).toBe("title (2).md");
  expect(claimName(taken, "TITLE", ".md")).toBe("TITLE (3).md");
});

test("skips a number already used by a real title", () => {
  const taken = new Set<string>();
  claimName(taken, "Title (2)", ".md");
  claimName(taken, "Title", ".md");
  expect(claimName(taken, "Title", ".md")).toBe("Title (3).md");
});

test("shares the namespace between folders and files", () => {
  const taken = new Set<string>();
  expect(claimName(taken, "Plan.md")).toBe("Plan.md");
  expect(claimName(taken, "Plan", ".md")).toBe("Plan (2).md");
});

test("counts UTF-8 bytes per character", () => {
  expect(["a", "é", "€", "🎉"].map(utf8Size)).toEqual([1, 2, 3, 4]);
});
