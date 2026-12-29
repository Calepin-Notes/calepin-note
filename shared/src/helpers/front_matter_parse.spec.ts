import { expect, test } from "vitest";
import { noteMarkdown, yamlQuote, type NoteFrontMatter } from "./front_matter.js";
import { parseFrontMatter, yamlUnquote } from "./front_matter_parse.js";
import { linearGrowth, timeGrowth } from "../testing/time_growth.js";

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

test("reads back a double-quoted scalar written by yamlQuote", () => {
  const value = 'Say "hi" \\ bye\n\ttab   \u0001 é 🎉';

  expect(yamlUnquote(yamlQuote(value))).toBe(value);
});

test("reads a single-quoted scalar with a doubled quote", () => {
  expect(yamlUnquote("'it''s here'")).toBe("it's here");
});

test("reads a plain scalar without its trailing comment", () => {
  expect(yamlUnquote("  Groceries # weekly  ")).toBe("Groceries");
});

test("round-trips an exported note", () => {
  const body = "# Groceries\n\n- milk\n";

  const parsed = parseFrontMatter(noteMarkdown(fields, body));

  expect(parsed).toEqual({ fields, body });
});

test("round-trips tricky titles, empty lists and a rule in the body", () => {
  const tricky: NoteFrontMatter = {
    ...fields,
    title: 'A: "quoted" #1\nsecond line',
    notebook: [],
    tags: ["a, b", "- dash"],
  };
  const body = "\nfirst\n\n---\n\nafter the rule\r\n";

  const parsed = parseFrontMatter(noteMarkdown(tricky, body));

  expect(parsed).toEqual({ fields: tricky, body });
});

test("reads CRLF files and a leading byte order mark", () => {
  const text = '﻿---\r\ntitle: "Hello"\r\npinned: true\r\n---\r\n\r\nBody\r\n';

  const parsed = parseFrontMatter(text);

  expect(parsed).toEqual({
    fields: { title: "Hello", pinned: true },
    body: "Body\r\n",
  });
});

test("reads plain scalars, inline lists and comma separated tags", () => {
  const text = [
    "---",
    "title: My note",
    'notebook: [Work, "Big, project"]',
    "tags: idea, todo",
    "---",
    "Body",
  ].join("\n");

  const parsed = parseFrontMatter(text);

  expect(parsed.fields).toEqual({
    title: "My note",
    notebook: ["Work", "Big, project"],
    tags: ["idea", "todo"],
  });
  expect(parsed.body).toBe("Body");
});

test("accepts the date keys other apps write", () => {
  const text = "---\ncreated: 2024-05-01T08:00:00Z\nmodified: 2024-05-02\n---\n";

  const parsed = parseFrontMatter(text);

  expect(parsed.fields).toEqual({
    created_at: "2024-05-01T08:00:00Z",
    updated_at: "2024-05-02",
  });
});

test("prefers our own date keys over the aliases", () => {
  const text = "---\ndate: 2020-01-01\ncreated_at: 2024-05-01\n---\n";

  expect(parseFrontMatter(text).fields.created_at).toBe("2024-05-01");
});

test("ignores unknown keys and drops invalid status and pinned values", () => {
  const text = "---\nauthor: Ada\nstatus: someday\npinned: maybe\n---\nBody";

  expect(parseFrontMatter(text)).toEqual({ fields: {}, body: "Body" });
});

test("keeps the whole text when there is no front matter", () => {
  const text = "# Title\n\nBody";

  expect(parseFrontMatter(text)).toEqual({ fields: {}, body: text });
});

test("keeps the whole text when the block is not closed", () => {
  const text = "---\ntitle: Open\n\nBody";

  expect(parseFrontMatter(text)).toEqual({ fields: {}, body: text });
});

test("does not take two horizontal rules around prose for front matter", () => {
  const text = "---\nJust a paragraph between rules.\n---\nBody";

  expect(parseFrontMatter(text)).toEqual({ fields: {}, body: text });
});

test("drops a pinned or status value named like an object method", () => {
  const { fields } = parseFrontMatter(
    "---\npinned: constructor\nstatus: toString\n---\nbody",
  );

  expect(fields).toEqual({});
});

test("drops a trailing comment after a long run of spaces in linear time", () => {
  const growth = timeGrowth({
    size: 100_000,
    input: (spaces) => `a${" ".repeat(spaces)}b # note`,
    run: yamlUnquote,
  });

  expect(growth).toBeLessThan(linearGrowth);
  expect(yamlUnquote(`a${" ".repeat(100_000)}b # note`)).toBe(`a${" ".repeat(100_000)}b`);
  expect(yamlUnquote("C# notes")).toBe("C# notes");
});

test("keeps an escape that names no character as it is written", () => {
  expect(yamlUnquote('"\\UFFFFFFFF \\x41"')).toBe("\\UFFFFFFFF A");
  expect(yamlUnquote('"\\constructor"')).toBe("constructor");
});
