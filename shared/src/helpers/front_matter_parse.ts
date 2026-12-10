import { noteStatuses, type NoteStatus } from "../entities.js";
import type { NoteFrontMatter } from "./front_matter.js";

/**
 * Reads the YAML front matter of an imported Markdown file (SPEC §8.8): the
 * subset written by `frontMatterBlock`, plus what other note apps commonly
 * write (plain and single-quoted scalars, inline lists, `created` /
 * `modified` keys). Not a YAML parser: a block it cannot read is left in
 * the body, so nothing of the file is lost.
 */
export interface ParsedFrontMatter {
  /** Fields found and valid; dates are returned as written. */
  fields: Partial<NoteFrontMatter>;
  /** Text after the block (the whole text when there is none). */
  body: string;
}

/** Inverse of `shortEscapes` in the writer, plus the other YAML short forms. */
const shortUnescapes: Record<string, string> = {
  "0": "\0",
  a: "\u0007",
  b: "\b",
  t: "\t",
  n: "\n",
  v: "\v",
  f: "\f",
  r: "\r",
  e: "\u001B",
  N: "\u0085",
  _: " ",
  L: " ",
  P: " ",
};

const escapeSequence =
  /\\(?:x([0-9A-Fa-f]{2})|u([0-9A-Fa-f]{4})|U([0-9A-Fa-f]{8})|([\s\S]))/g;

function shortUnescape(char: string): string {
  return Object.hasOwn(shortUnescapes, char) ? (shortUnescapes[char] ?? char) : char;
}

const lastCodePoint = 0x10ffff;

/** The character of a code point; `null` past the last one Unicode has. */
function codePointText(codePoint: number): string | null {
  return codePoint <= lastCodePoint ? String.fromCodePoint(codePoint) : null;
}

function unescapeDoubleQuoted(inner: string): string {
  return inner.replace(
    escapeSequence,
    (_match, hex2?: string, hex4?: string, hex8?: string, char?: string) => {
      const hex = hex2 ?? hex4 ?? hex8;
      if (hex !== undefined) return codePointText(parseInt(hex, 16)) ?? _match;
      return shortUnescape(char ?? "");
    },
  );
}

function isWrappedIn(text: string, quote: string): boolean {
  return text.length >= 2 && text.startsWith(quote) && text.endsWith(quote);
}

/**
 * Value of a YAML scalar: double-quoted (inverse of `yamlQuote`),
 * single-quoted, or plain (a trailing ` # comment` is dropped).
 */
export function yamlUnquote(scalar: string): string {
  const text = scalar.trim();
  if (isWrappedIn(text, '"')) return unescapeDoubleQuoted(text.slice(1, -1));
  if (isWrappedIn(text, "'")) return text.slice(1, -1).replaceAll("''", "'");
  return withoutComment(text);
}

/**
 * A plain scalar without its ` # comment`: a `#` only opens one after a
 * space. Found by index: a pattern would backtrack on long runs of spaces.
 */
function withoutComment(text: string): string {
  let hash = text.indexOf("#", 1);
  while (hash > 0 && !/\s/.test(text.charAt(hash - 1))) {
    hash = text.indexOf("#", hash + 1);
  }
  return hash > 0 ? text.slice(0, hash).trimEnd() : text;
}

/** Items of an inline list body, split on the commas outside quotes. */
function splitInlineList(inner: string): string[] {
  const items = inner.match(/\s*(?:"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^,]+)/g) ?? [];
  return items.map(yamlUnquote).filter((item) => item !== "");
}

type RawValue = string | string[];

interface RawEntry {
  key: string;
  value: RawValue;
}

const keyLine = /^([A-Za-z_][\w-]*):(?:[ \t]+(.*))?$/;
const itemLine = /^\s*-\s+(.*)$/;

/**
 * Entries of the block, or `null` when a line is neither `key: value`, a
 * list item under a key, nor blank (then it is not front matter we read).
 */
function readEntries(lines: readonly string[]): RawEntry[] | null {
  return lines.reduce<RawEntry[] | null>((entries, line) => {
    if (entries === null || line.trim() === "") return entries;
    const item = itemLine.exec(line);
    const last = entries.at(-1);
    if (item && last && Array.isArray(last.value)) {
      last.value.push(yamlUnquote(item[1] ?? ""));
      return entries;
    }
    const pair = keyLine.exec(line.trimEnd());
    if (!pair) return null;
    return [...entries, { key: pair[1] ?? "", value: readValue(pair[2]) }];
  }, []);
}

/** A key with nothing after it opens a block list (possibly empty). */
function readValue(text: string | undefined): RawValue {
  const value = (text ?? "").trim();
  if (value === "") return [];
  if (/^\[.*\]$/.test(value)) {
    return splitInlineList(value.slice(1, -1));
  }
  return yamlUnquote(value);
}

function asText(value: RawValue | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** A list, or a scalar split on commas (`tags: a, b`). */
function asList(value: RawValue | undefined): string[] | undefined {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) return value;
  return value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "");
}

function asStatus(value: RawValue | undefined): NoteStatus | undefined {
  return noteStatuses.find((status) => status === value);
}

const booleans = new Map([
  ["true", true],
  ["false", false],
]);

function asBoolean(value: RawValue | undefined): boolean | undefined {
  return typeof value === "string"
    ? booleans.get(value.toLowerCase())
    : undefined;
}

/** Drops the keys whose value is `undefined`. */
function defined<T extends object>(fields: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

function toFields(entries: readonly RawEntry[]): Partial<NoteFrontMatter> {
  const raw = new Map(entries.map((entry) => [entry.key, entry.value]));
  const first = (...keys: string[]) =>
    keys.map((key) => raw.get(key)).find((value) => value !== undefined);
  return defined({
    id: asText(raw.get("id")),
    title: asText(raw.get("title")),
    notebook: asList(raw.get("notebook")),
    tags: asList(raw.get("tags")),
    status: asStatus(raw.get("status")),
    pinned: asBoolean(raw.get("pinned")),
    created_at: asText(first("created_at", "created", "date")),
    updated_at: asText(first("updated_at", "updated", "modified")),
  });
}

const opening = /^﻿?---[ \t]*\r?\n/;
const closing = /^---[ \t]*$/;

/**
 * Splits a Markdown file into its front matter fields and its body. The
 * blank line `noteMarkdown` writes after the block is removed, so an
 * exported note reads back with its exact body.
 */
export function parseFrontMatter(text: string): ParsedFrontMatter {
  const none = { fields: {}, body: text };
  const start = opening.exec(text);
  if (!start) return none;
  const lines = text.slice(start[0].length).split("\n");
  const end = lines.findIndex((line) => closing.test(line.replace(/\r$/, "")));
  if (end < 0) return none;
  const entries = readEntries(
    lines.slice(0, end).map((line) => line.replace(/\r$/, "")),
  );
  if (entries === null) return none;
  const rest = lines.slice(end + 1).join("\n");
  return { fields: toFields(entries), body: rest.replace(/^\r?\n/, "") };
}
