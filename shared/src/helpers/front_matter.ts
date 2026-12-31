import type { Note, NoteStatus } from '../entities.js'

/**
 * YAML front matter of an exported note (SPEC §7, §8.8). The same format is
 * written by the client's « Exporter tout » and by the server's full export,
 * so an archive reads the same whichever side produced it.
 */
export interface NoteFrontMatter {
  id: string
  title: string
  /**
   * Notebook path from the top level, one name per item (empty when the
   * notebook is gone). A list, not names joined by « / »: a notebook named
   * « A / B » and sub-notebook « B » of « A » stay distinct.
   */
  notebook: readonly string[]
  tags: readonly string[]
  status: NoteStatus
  pinned: boolean
  created_at: string
  updated_at: string
}

/** Escapes that have a short form in YAML double-quoted scalars. */
const shortEscapes: Record<string, string> = {
  '\\': '\\\\',
  '"': '\\"',
  '\0': '\\0',
  '\t': '\\t',
  '\n': '\\n',
  '\r': '\\r',
}

/**
 * Characters escaped inside quotes: backslash, quote, C0 and C1 controls,
 * DEL, and the characters YAML 1.1 reads as line breaks (NEL, LS, PS) or
 * that are not printable (BOM, U+FFFE, U+FFFF).
 */
// eslint-disable-next-line no-control-regex -- control characters are what is escaped
const needsEscape = /[\\"\u0000-\u001F\u007F-\u009F\u2028\u2029\uFEFF\uFFFE\uFFFF]/g

function escapeChar(char: string): string {
  return (
    shortEscapes[char] ?? `\\u${char.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}`
  )
}

/**
 * Double-quoted YAML scalar, valid in YAML 1.1 and 1.2, that reads back as
 * exactly `value` (a lone surrogate, which UTF-8 cannot carry, becomes
 * U+FFFD). Quoting every string avoids YAML's implicit types (`yes`, `1.0`,
 * `2026-12-08`, `null`…) and leading indicators (`-`, `#`, `&`, `*`…).
 */
export function yamlQuote(value: string): string {
  return `"${value.toWellFormed().replace(needsEscape, escapeChar)}"`
}

function yamlList(key: string, values: readonly string[]): string[] {
  if (values.length === 0) return [`${key}: []`]
  return [`${key}:`, ...values.map((value) => `  - ${yamlQuote(value)}`)]
}

/**
 * The `---` delimited block, ending with a newline.
 */
export function frontMatterBlock(fields: NoteFrontMatter): string {
  return [
    '---',
    `id: ${yamlQuote(fields.id)}`,
    `title: ${yamlQuote(fields.title)}`,
    ...yamlList('notebook', fields.notebook),
    ...yamlList('tags', fields.tags),
    `status: ${fields.status}`,
    `pinned: ${fields.pinned}`,
    `created_at: ${yamlQuote(fields.created_at)}`,
    `updated_at: ${yamlQuote(fields.updated_at)}`,
    '---',
    '',
  ].join('\n')
}

/**
 * Exported `.md` file: front matter, a blank line, then the body exactly
 * as stored (line endings included).
 */
export function noteMarkdown(fields: NoteFrontMatter, body: string): string {
  return `${frontMatterBlock(fields)}\n${body}`
}

/**
 * Front matter fields of a note, given where it lives and its tag names.
 */
export function noteFrontMatter(
  note: Note,
  place: { notebook: readonly string[]; tags: readonly string[] }
): NoteFrontMatter {
  return {
    id: note.id,
    title: note.title,
    notebook: place.notebook,
    tags: place.tags,
    status: note.status,
    pinned: note.pinned,
    created_at: note.created_at,
    updated_at: note.updated_at,
  }
}
