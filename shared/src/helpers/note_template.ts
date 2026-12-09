import { noteStatuses, type Locale, type NoteStatus } from '../entities.js'
import { formatDate, type DateStyle } from './date_format.js'

/**
 * Note templates (SPEC §8.6). A template is plain Markdown; nothing in it is
 * ever executed, every rule below is string substitution:
 *
 * - An optional YAML front matter at the very start (`---` … `---`) may set
 *   `title` (placeholders allowed), `tags` (list of names), `notebook`
 *   (path from the top level as a list, `["Work", "Projects"]`, or a single
 *   name) and `status` (`none`, `active`, `on_hold`, `completed`,
 *   `dropped`). Unknown keys are ignored; the block is not copied into the
 *   note. Only scalars and flat lists are read: quoted (`"…"`, `'…'`) or
 *   plain strings, `[a, b]` or `- a` lists. A plain tag may keep its hash
 *   (`[#meeting]`, `- #idea`); elsewhere `#` starts a comment, as in YAML.
 * - Placeholders: `{{date}}`, `{{time}}`, `{{datetime}}` in the app locale;
 *   `{{date:YYYY-MM-DD}}` with the tokens `YYYY`, `MM`, `DD`, `HH`, `mm`,
 *   `ss`, `dddd` (weekday name) and `MMMM` (month name), other characters
 *   copied as they are (`{{time:…}}` and `{{datetime:…}}` accept the same
 *   pattern); `{{title}}` (body only) is the note's title. An unknown
 *   placeholder is left as it is.
 * - Instructions for AI agents, `<!-- agent: … -->` (one or several lines),
 *   are kept in the template for agents to read and removed from the notes
 *   created from it.
 *
 * Shared by the SPA and the MCP server, which both create notes from templates.
 */

export interface TemplateFields {
  /** Title with its placeholders, `null` when not set. */
  title: string | null
  tags: string[]
  /** Notebook path from the top level, `null` when not set. */
  notebook: string[] | null
  status: NoteStatus | null
}

export interface ParsedTemplate {
  fields: TemplateFields
  /** What follows the front matter (the whole source when there is none). */
  body: string
}

export interface TemplateContext {
  now: Date
  locale: Locale
}

export interface PlaceholderContext extends TemplateContext {
  /** Value of `{{title}}`; left as is when undefined. */
  title?: string
}

/** Note fields produced by a template. */
export interface RenderedTemplate {
  title: string
  body: string
  tags: string[]
  notebook: string[] | null
  status: NoteStatus | null
}

type YamlValue = string | string[]

interface YamlEntry {
  key: string
  inline: string
  items: string[]
}

const keyLine = /^([A-Za-z_][\w-]*)[ \t]*:(?:[ \t]+(.*))?$/
const listItemLine = /^[ \t]*-(?:[ \t]+(.*))?$/
const doubleQuoted = /^"((?:[^"\\]|\\.)*)"/
const singleQuoted = /^'((?:[^']|'')*)'/
/**
 * An item of a `[a, b]` list: a quoted string (white space before it
 * allowed, so `[a, "b, c"]` keeps its comma) or plain text up to the next
 * comma. Each quote stops at its closing quote: linear on any input.
 */
const flowItem = /[ \t]*(?:"(?:[^"\\]|\\.)*"|'(?:[^']|'')*')|[^,]+/g
/** A plain tag written with its hash, `#idea` (a `#` then no space). */
const hashTag = /^#\S/
const escapeSequence = /\\(u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8}|x[0-9A-Fa-f]{2}|.)/g

const shortUnescapes: Record<string, string> = {
  n: '\n',
  t: '\t',
  r: '\r',
  '0': '\0',
}

function unescapeChar(_match: string, sequence: string): string {
  if (sequence.length > 1) {
    const code = Number.parseInt(sequence.slice(1), 16)
    return code <= 0x10ffff ? String.fromCodePoint(code) : '�'
  }
  return Object.hasOwn(shortUnescapes, sequence) ? (shortUnescapes[sequence] ?? sequence) : sequence
}

/**
 * Value of a YAML scalar: double-quoted (with escapes, as written by the
 * export front matter), single-quoted, or plain (a trailing ` #` comment
 * removed). An unterminated quote is read as plain text.
 */
export function readYamlScalar(raw: string): string {
  const text = raw.trim()
  const double = doubleQuoted.exec(text)
  if (double) return (double[1] ?? '').replace(escapeSequence, unescapeChar)
  const single = singleQuoted.exec(text)
  if (single) return (single[1] ?? '').replaceAll("''", "'")
  return text.replace(/(?:^|[ \t])#.*$/, '').trim()
}

/**
 * A tag item: like `readYamlScalar`, except that a plain item starting
 * with `#` and no space after it is the tag written with its hash, which is
 * dropped (`#idea` → `idea`, only one `#`). A `#` followed by a space stays
 * a comment (`# none yet`, `idea # from the inbox`); a quoted item is kept
 * as written (`"#hash"`, as exported).
 */
export function readTagScalar(raw: string): string {
  const text = raw.trim()
  return readYamlScalar(hashTag.test(text) ? text.slice(1) : text)
}

type ScalarReader = (raw: string) => string

/** Keys whose items are read by their own rule, the others by `readYamlScalar`. */
const scalarReaders = new Map<string, ScalarReader>([['tags', readTagScalar]])

function readFlowList(inline: string, readScalar: ScalarReader): string[] {
  const end = inline.lastIndexOf(']')
  const inner = inline.slice(1, end === -1 ? undefined : end)
  return (inner.match(flowItem) ?? []).map(readScalar)
}

function readValue(entry: YamlEntry): YamlValue {
  const readScalar = scalarReaders.get(entry.key) ?? readYamlScalar
  if (entry.inline.startsWith('[')) return readFlowList(entry.inline, readScalar)
  if (entry.inline === '') return entry.items.map(readScalar)
  return readScalar(entry.inline)
}

/** `key: value` lines, each with the `- item` lines that follow it. */
function yamlEntries(lines: readonly string[]): YamlEntry[] {
  return lines.reduce<YamlEntry[]>((entries, line) => {
    const item = listItemLine.exec(line)
    const last = entries.at(-1)
    if (item && last && last.inline === '') {
      last.items.push(item[1] ?? '')
      return entries
    }
    const pair = keyLine.exec(line)
    if (pair) {
      const inline = (pair[2] ?? '').trim()
      entries.push({ key: (pair[1] ?? '').toLowerCase(), inline, items: [] })
    }
    return entries
  }, [])
}

/**
 * Reads the small YAML subset of a template front matter (scalars and
 * flat lists); the last occurrence of a key wins.
 */
export function readYamlLines(lines: readonly string[]): Map<string, YamlValue> {
  return new Map(yamlEntries(lines).map((entry) => [entry.key, readValue(entry)]))
}

/**
 * Front matter lines (without the `---` delimiters) and the rest of the
 * text. No closing delimiter: there is no front matter.
 */
export function splitFrontMatter(source: string): { yaml: string[] | null; body: string } {
  const text = source.replace(/^﻿/, '')
  const lines = text.split('\n')
  if (lines[0]?.trimEnd() !== '---') return { yaml: null, body: text }
  const end = lines.findIndex((line, index) => index > 0 && /^(?:---|\.\.\.)\s*$/.test(line))
  if (end === -1) return { yaml: null, body: text }
  return {
    yaml: lines.slice(1, end).map((line) => line.replace(/\r$/, '')),
    body: lines.slice(end + 1).join('\n'),
  }
}

/**
 * Template source holding a note's body as it is: a body starting with a
 * `---` line would be read as a front matter, so an empty front matter is
 * put before it (used by « Save as template »).
 */
export function templateSourceFromNote(body: string): string {
  const firstLine = body.replace(/^\uFEFF/, '').split('\n', 1)[0] ?? ''
  return firstLine.trimEnd() === '---' ? `---\n---\n${body}` : body
}

function asText(value: YamlValue | undefined): string | null {
  return typeof value === 'string' ? value : null
}

function asList(value: YamlValue | undefined): string[] {
  const items = typeof value === 'string' ? [value] : (value ?? [])
  return items.map((item) => item.trim()).filter((item) => item !== '')
}

function asStatus(value: YamlValue | undefined): NoteStatus | null {
  const text = asText(value)?.trim() ?? ''
  return noteStatuses.find((status) => status === text) ?? null
}

function templateFields(values: ReadonlyMap<string, YamlValue>): TemplateFields {
  const notebook = asList(values.get('notebook'))
  return {
    title: asText(values.get('title')),
    tags: asList(values.get('tags')),
    notebook: notebook.length > 0 ? notebook : null,
    status: asStatus(values.get('status')),
  }
}

/**
 * Front matter fields and body of a template. Malformed input never
 * throws: what cannot be read is ignored.
 */
export function parseTemplate(source: string): ParsedTemplate {
  const { yaml, body } = splitFrontMatter(source)
  return { fields: templateFields(readYamlLines(yaml ?? [])), body }
}

/** Start of an agent block: `<!--`, optional white space, `agent:` (any case). */
const agentOpening = /<!--[ \t\r\n]*agent:/gi
const agentClosing = '-->'

/** An agent block: its bounds and those of its instructions. */
interface AgentBlock {
  start: number
  end: number
  content: string
}

/**
 * The `<!-- agent: … -->` blocks of a text, each closed by the first `-->`
 * after it. Linear: the closing is found with `indexOf`, and once one block
 * is left unclosed no later one can be closed either.
 */
function agentBlocks(text: string): AgentBlock[] {
  const blocks: AgentBlock[] = []
  const opening = new RegExp(agentOpening.source, agentOpening.flags)
  for (let match = opening.exec(text); match; match = opening.exec(text)) {
    const contentStart = match.index + match[0].length
    const close = text.indexOf(agentClosing, contentStart)
    if (close < 0) break
    const end = close + agentClosing.length
    blocks.push({ start: match.index, end, content: text.slice(contentStart, close) })
    opening.lastIndex = end
  }
  return blocks
}

/** Start of the line when only spaces or tabs come before `index` on it, otherwise `null`. */
function blankLineStart(text: string, index: number): number | null {
  let start = index
  while (start > 0 && (text[start - 1] === ' ' || text[start - 1] === '\t')) start--
  return start === 0 || text[start - 1] === '\n' ? start : null
}

/** Spaces or tabs, then the line break or the end of the text. */
const blankLineEnd = /[ \t]*(?:\r?\n|$)/y

/**
 * Range a block takes away: its whole line(s) with the line break when it
 * stands alone on them (white space around it aside), otherwise itself only.
 * Only the white space next to the block is scanned.
 */
function removedRange(text: string, block: AgentBlock): [number, number] {
  const lineStart = blankLineStart(text, block.start)
  const lineEnd = new RegExp(blankLineEnd.source, blankLineEnd.flags)
  lineEnd.lastIndex = block.end
  const trailing = lineEnd.exec(text)
  if (lineStart === null || !trailing) return [block.start, block.end]
  return [lineStart, block.end + trailing[0].length]
}

/** Removes the `<!-- agent: … -->` blocks. */
export function removeAgentBlocks(text: string): string {
  const ranges = agentBlocks(text).map((block) => removedRange(text, block))
  const keptStarts = [0, ...ranges.map(([, end]) => end)]
  const keptEnds = [...ranges.map(([start]) => start), text.length]
  return keptStarts.map((from, index) => text.slice(from, Math.max(from, keptEnds[index] ?? from))).join('')
}

/** Text of the `<!-- agent: … -->` blocks, for agents reading the template. */
export function templateAgentInstructions(source: string): string[] {
  return agentBlocks(source).map((block) => block.content.trim())
}

const patternTokens = /YYYY|MMMM|MM|DD|dddd|HH|mm|ss/g

const pad = (value: number) => String(value).padStart(2, '0')

/**
 * A moment written with the pattern tokens (`YYYY-MM-DD`, `dddd DD MMMM`…),
 * names in `locale`, figures in the device's time zone.
 */
export function formatDatePattern(date: Date, pattern: string, locale: Locale): string {
  const iso = date.toISOString()
  const values: Record<string, () => string> = {
    YYYY: () => String(date.getFullYear()),
    MMMM: () => formatDate(iso, locale, 'month'),
    MM: () => pad(date.getMonth() + 1),
    DD: () => pad(date.getDate()),
    dddd: () => formatDate(iso, locale, 'weekday'),
    HH: () => pad(date.getHours()),
    mm: () => pad(date.getMinutes()),
    ss: () => pad(date.getSeconds()),
  }
  return pattern.replace(patternTokens, (token) => values[token]?.() ?? token)
}

const dateStylesByName = new Map<string, DateStyle>([
  ['date', 'date'],
  ['time', 'time'],
  ['datetime', 'dateTime'],
])

/**
 * `{{name}}` or `{{name:format}}`, spaces allowed around the name. No two
 * parts can take the same characters and the format stops at the next brace
 * or line break, so an attempt never crosses another `{{` (linear on any
 * input, see the tests).
 */
const placeholder = /\{\{[ \t]*([A-Za-z]+)[ \t]*(?::([^{}\n]*))?\}\}/g

function placeholderValue(
  name: string,
  format: string | undefined,
  context: PlaceholderContext
): string | null {
  const key = name.toLowerCase()
  if (key === 'title') return format === undefined ? (context.title ?? null) : null
  const style = dateStylesByName.get(key)
  if (!style) return null
  const pattern = format?.trim() ?? ''
  if (pattern !== '') return formatDatePattern(context.now, pattern, context.locale)
  return formatDate(context.now.toISOString(), context.locale, style)
}

/** Replaces the known placeholders; unknown ones are left as they are. */
export function fillPlaceholders(text: string, context: PlaceholderContext): string {
  return text.replace(
    placeholder,
    (match, name: string, format: string | undefined) => placeholderValue(name, format, context) ?? match
  )
}

/**
 * Fields of a note created from a template: front matter read, title and
 * body filled, agent blocks removed, leading blank lines dropped.
 */
export function renderTemplate(source: string, context: TemplateContext): RenderedTemplate {
  const { fields, body } = parseTemplate(source)
  const title = fillPlaceholders(removeAgentBlocks(fields.title ?? ''), context).trim()
  const content = removeAgentBlocks(body).replace(/^(?:[ \t]*\r?\n)+/, '')
  return {
    title,
    body: fillPlaceholders(content, { ...context, title }),
    tags: fields.tags,
    notebook: fields.notebook,
    status: fields.status,
  }
}
