import { noteStatuses, type Locale, type NoteStatus } from '../entities.js'
import { formatDate, zonedParts, type DateStyle } from './date_format.js'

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
 *   plain strings, `[a, b]` or `- a` lists.
 * - Placeholders: `{{date}}`, `{{time}}`, `{{datetime}}` in the app locale;
 *   `{{date:YYYY-MM-DD}}` with the tokens `YYYY`, `MM`, `DD`, `HH`, `mm`,
 *   `ss`, `dddd` (weekday name) and `MMMM` (month name), other characters
 *   copied as they are (`{{time:…}}` and `{{datetime:…}}` accept the same
 *   pattern); `{{title}}` (body only) is the note's title. An unknown
 *   placeholder is left as it is.
 * - A backslash before a placeholder (`\{{date}}`) writes it as it is,
 *   without the backslash. Only one goes: `\\{{date}}` writes `\{{date}}`.
 *   Before anything else, a backslash is ordinary text.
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
  /**
   * IANA time zone the dates are written in; the device's time zone when
   * omitted (the SPA). The MCP server passes the user's time zone.
   */
  timeZone?: string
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
const flowItem = /"(?:[^"\\]|\\.)*"|'(?:[^']|'')*'|[^,]+/g
/** Not the backslash of an escaped placeholder (`"\{{date}}"`): it is kept for `fillPlaceholders`. */
const escapeSequence = /\\(?!\{\{)(u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8}|x[0-9A-Fa-f]{2}|.)/g

const shortUnescapes: Record<string, string> = {
  'n': '\n',
  't': '\t',
  'r': '\r',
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

function readFlowList(inline: string): string[] {
  const end = inline.lastIndexOf(']')
  const inner = inline.slice(1, end === -1 ? undefined : end)
  return (inner.match(flowItem) ?? []).map(readYamlScalar)
}

function readValue(entry: YamlEntry): YamlValue {
  if (entry.inline.startsWith('[')) return readFlowList(entry.inline)
  if (entry.inline === '') return entry.items.map(readYamlScalar)
  return readYamlScalar(entry.inline)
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
  const text = source.replace(/^\uFEFF/, '')
  const lines = text.split('\n')
  if (lines[0]?.trimEnd() !== '---') return { yaml: null, body: text }
  const end = lines.findIndex((line, index) => index > 0 && /^(?:---|\.\.\.)\s*$/.test(line))
  if (end === -1) return { yaml: null, body: text }
  return {
    yaml: lines.slice(1, end).map((line) => line.replace(/\r$/, '')),
    body: lines.slice(end + 1).join('\n'),
  }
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
  return keptStarts
    .map((from, index) => text.slice(from, Math.max(from, keptEnds[index] ?? from)))
    .join('')
}

/** Text of the `<!-- agent: … -->` blocks, for agents reading the template. */
export function templateAgentInstructions(source: string): string[] {
  return agentBlocks(source).map((block) => block.content.trim())
}

const patternTokens = /YYYY|MMMM|MM|DD|dddd|HH|mm|ss/g

const pad = (value: number) => String(value).padStart(2, '0')

/**
 * A moment written with the pattern tokens (`YYYY-MM-DD`, `dddd DD MMMM`…),
 * names in `locale`, figures in `timeZone` (the device's when omitted).
 */
export function formatDatePattern(
  date: Date,
  pattern: string,
  locale: Locale,
  timeZone?: string
): string {
  const iso = date.toISOString()
  const parts = zonedParts(date, timeZone)
  const values: Record<string, () => string> = {
    YYYY: () => String(parts.year),
    MMMM: () => formatDate(iso, locale, 'month', timeZone),
    MM: () => pad(parts.month),
    DD: () => pad(parts.day),
    dddd: () => formatDate(iso, locale, 'weekday', timeZone),
    HH: () => pad(parts.hour),
    mm: () => pad(parts.minute),
    ss: () => pad(parts.second),
  }
  return pattern.replace(patternTokens, (token) => values[token]?.() ?? token)
}

const dateStylesByName = new Map<string, DateStyle>([
  ['date', 'date'],
  ['time', 'time'],
  ['datetime', 'dateTime'],
])

/**
 * `{{name}}` or `{{name:format}}`, spaces allowed around the name, with the
 * backslash that escapes it. No two parts can take the same characters and
 * the format stops at the next brace or line break, so an attempt never
 * crosses another `{{` (linear on any input, see the tests).
 */
const placeholder = /(\\?)\{\{[ \t]*([A-Za-z]+)[ \t]*(?::([^{}\n]*))?\}\}/g

/** Whether the syntax has this placeholder, a value being known for it or not. */
function isPlaceholder(name: string, format: string | undefined): boolean {
  const key = name.toLowerCase()
  return key === 'title' ? format === undefined : dateStylesByName.has(key)
}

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
  if (pattern !== '')
    return formatDatePattern(context.now, pattern, context.locale, context.timeZone)
  return formatDate(context.now.toISOString(), context.locale, style, context.timeZone)
}

/**
 * Replaces the known placeholders, and takes the backslash off the escaped
 * ones; unknown placeholders are left as they are, backslash included.
 */
export function fillPlaceholders(text: string, context: PlaceholderContext): string {
  return text.replace(
    placeholder,
    (match, backslash: string, name: string, format: string | undefined) => {
      if (backslash === '') return placeholderValue(name, format, context) ?? match
      return isPlaceholder(name, format) ? match.slice(1) : match
    }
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
