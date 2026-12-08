import { expect, test } from "vitest";
import type { Note } from "../entities.js";
import {
  frontMatterBlock,
  noteFrontMatter,
  noteMarkdown,
  yamlQuote,
  type NoteFrontMatter,
} from "./front_matter.js";

const fields: NoteFrontMatter = {
  id: "0193a000-0000-7000-8000-000000000001",
  title: "Groceries",
  notebook: ["Home", "Errands"],
  tags: ["food", "weekly"],
  status: "active",
  pinned: true,
  created_at: "2026-12-01T10:00:00.000Z",
  updated_at: "2026-12-02T11:30:00.000Z",
};

test("quotes a plain string", () => {
  expect(yamlQuote("Groceries")).toBe('"Groceries"');
});

test("escapes quotes and backslashes", () => {
  expect(yamlQuote('Say "hi" \\ bye')).toBe('"Say \\"hi\\" \\\\ bye"');
});

test("escapes line breaks, tabs and other control characters", () => {
  expect(yamlQuote("a\nb\r\tc\u0001\u007F")).toBe(
    '"a\\nb\\r\\tc\\u0001\\u007F"',
  );
});

test("escapes the characters YAML 1.1 reads as line breaks, and a BOM", () => {
  expect(
    yamlQuote(`x${String.fromCharCode(0x85, 0x2028, 0x2029, 0xfeff)}`),
  ).toBe('"x\\u0085\\u2028\\u2029\\uFEFF"');
});

test("keeps colons, indicators and unicode inside the quotes", () => {
  expect(yamlQuote("- Meeting: #3 & *bold* — déjà vu 🎉")).toBe(
    '"- Meeting: #3 & *bold* — déjà vu 🎉"',
  );
});

test("quotes values YAML would read as other types", () => {
  expect(["yes", "null", "1.0", "2026-12-08", "~"].map(yamlQuote)).toEqual([
    '"yes"',
    '"null"',
    '"1.0"',
    '"2026-12-08"',
    '"~"',
  ]);
});

test("replaces a lone surrogate, which UTF-8 cannot carry", () => {
  expect(yamlQuote(`a${String.fromCharCode(0xd800)}b`)).toBe('"a\uFFFDb"');
});

test("reads back as the original string through a JSON-compatible parser", () => {
  const tricky = 'He said: "ok"\n\\path\t\u0001end';
  expect(JSON.parse(yamlQuote(tricky))).toBe(tricky);
});

test("writes the block with every field in a fixed order", () => {
  expect(frontMatterBlock(fields)).toBe(
    [
      "---",
      'id: "0193a000-0000-7000-8000-000000000001"',
      'title: "Groceries"',
      "notebook:",
      '  - "Home"',
      '  - "Errands"',
      "tags:",
      '  - "food"',
      '  - "weekly"',
      "status: active",
      "pinned: true",
      'created_at: "2026-12-01T10:00:00.000Z"',
      'updated_at: "2026-12-02T11:30:00.000Z"',
      "---",
      "",
    ].join("\n"),
  );
});

test("keeps a notebook named with a slash apart from a sub-notebook", () => {
  const named = frontMatterBlock({ ...fields, notebook: ["A / B"] });
  const nested = frontMatterBlock({ ...fields, notebook: ["A", "B"] });

  expect(named).toContain('\nnotebook:\n  - "A / B"\ntags:');
  expect(nested).toContain('\nnotebook:\n  - "A"\n  - "B"\ntags:');
});

test("writes an empty notebook path inline when the notebook is gone", () => {
  expect(frontMatterBlock({ ...fields, notebook: [] })).toContain(
    "\nnotebook: []\n",
  );
});

test("writes an empty tag list inline", () => {
  expect(frontMatterBlock({ ...fields, tags: [] })).toContain("\ntags: []\n");
});

test("puts the body after a blank line, line endings untouched", () => {
  const markdown = noteMarkdown(fields, "# Title\r\nline\r\n");
  expect(markdown.endsWith("---\n\n# Title\r\nline\r\n")).toBe(true);
});

test("builds the fields from a note and its place", () => {
  const note = {
    id: "n1",
    title: "T",
    status: "none",
    pinned: false,
    created_at: "c",
    updated_at: "u",
    body: "ignored",
  } as Note;
  expect(noteFrontMatter(note, { notebook: ["Inbox"], tags: ["a"] })).toEqual({
    id: "n1",
    title: "T",
    notebook: ["Inbox"],
    tags: ["a"],
    status: "none",
    pinned: false,
    created_at: "c",
    updated_at: "u",
  });
});
