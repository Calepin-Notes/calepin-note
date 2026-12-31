import type { LineEdit } from './ordered_list'
import { splitLine } from './line_prefix'

/**
 * Turns list items, or plain lines, into another kind of list (SPEC §8.2,
 * §8.3), as edits of the leading part of the lines: the cursor and the text
 * after the markers are left alone.
 */
export const listKinds = ['task', 'bullet', 'ordered'] as const
export type ListKind = (typeof listKinds)[number]
/** What a list can become: another kind of list, or lines without a marker. */
export type ListTarget = ListKind | 'plain'
export const listTargets: readonly ListTarget[] = [...listKinds, 'plain']

/** Lines of a list item, 0-based: its marker's line, and the line after its last one. */
export interface ItemLines {
  start: number
  end: number
}

const itemMarker = /^([-*+]|\d{1,9}[.)])(\s+|$)(\[[ xX]\](?:\s+|$))?/
const quoteMarker = /^\s{0,3}>\s?/

/** Splits the `>` marks a line starts with, `depth` of them at most. */
function splitQuote(line: string, depth = Number.POSITIVE_INFINITY): { quote: string; depth: number } {
  let quote = ''
  let count = 0
  while (count < depth) {
    const mark = quoteMarker.exec(line.slice(quote.length))?.[0]
    if (!mark) break
    quote += mark
    count += 1
  }
  return { quote, depth: count }
}

interface ParsedLine {
  quote: string
  quoteDepth: number
  indent: string
  /** Everything replaced by the new marker, the task's box included. */
  marker: string
  kind: ListKind | null
  done: boolean
  /** Column of the item's text, where the lines that belong to it start. */
  column: number
}

const columnOf = (space: string) =>
  [...space].reduce((at, char) => (char === '\t' ? at + 4 - (at % 4) : at + 1), 0)
const indentOf = (text: string) => /^\s*/.exec(text)?.[0] ?? ''

function parseLine(line: string): ParsedLine {
  const { quote, depth } = splitQuote(line)
  const rest = line.slice(quote.length)
  const indent = indentOf(rest)
  const match = itemMarker.exec(rest.slice(indent.length))
  if (!match) {
    // A heading or a quote becomes an item too: its marker goes.
    const other = splitLine(line)
    return {
      quote: '',
      quoteDepth: 0,
      indent: other.indent,
      marker: other.marker,
      kind: null,
      done: false,
      column: columnOf(other.indent),
    }
  }
  const [marker, bullet = '', space = '', box = ''] = match
  const listKind = /\d/.test(bullet) ? 'ordered' : 'bullet'
  return {
    quote,
    quoteDepth: depth,
    indent,
    marker,
    kind: box ? 'task' : listKind,
    done: /x/i.test(box),
    column: columnOf(indent + bullet + (space || ' ')),
  }
}

/** Kind of the item a line starts, `null` for any other line. */
export function itemKindOf(line: string): ListKind | null {
  return parseLine(line).kind
}

/** The kind all the items share, `null` when they differ (or without any). */
export function commonKind(lines: readonly string[], items: readonly ItemLines[]): ListKind | null {
  const kinds = new Set(items.map((item) => itemKindOf(lines[item.start] ?? '')))
  const [kind = null] = kinds
  return kinds.size === 1 ? kind : null
}

/** Numbers of the ordered items, counted per indentation. */
class Numbering {
  private readonly counters = new Map<number, number>()

  next(indent: number): number {
    for (const level of [...this.counters.keys()]) if (level > indent) this.counters.delete(level)
    const number = (this.counters.get(indent) ?? 0) + 1
    this.counters.set(indent, number)
    return number
  }
}

const isBlank = (line: string) => line.replace(/^[\s>]*/, '') === ''

/** An item already converted: how far the lines that belong to it move. */
interface Converted extends ItemLines {
  quoteDepth: number
  column: number
  newColumn: number
}

/** `indent` moved by `by` columns; tabs are kept, they already reach further than any marker. */
function shifted(indent: string, by: number): string {
  if (by >= 0) return ' '.repeat(by) + indent
  const spaces = /^ */.exec(indent)?.[0].length ?? 0
  return indent.slice(Math.min(spaces, -by))
}

/** The innermost item a line belongs to: lazy lines, less indented than its text, belong to none. */
function ownerOf(converted: readonly Converted[], line: number, text: string): Converted | undefined {
  return converted.findLast((item) => {
    if (line <= item.start || line >= item.end) return false
    const { quote } = splitQuote(text, item.quoteDepth)
    return columnOf(indentOf(text.slice(quote.length))) >= item.column
  })
}

export interface ConversionOptions {
  /**
   * A whole list turned into plain text: each item becomes a paragraph of its
   * own, without indentation. Otherwise the preview would join them into one
   * paragraph, or read a nested item as code.
   */
  paragraphs?: boolean
}

/**
 * Edits that turn `items` (in order) into `target`. The lines under an item
 * follow its text when the width of its marker changes (`- ` is narrower than
 * `1. `), so nested lists stay nested.
 */
export function conversionEdits(
  lines: readonly string[],
  items: readonly ItemLines[],
  target: ListTarget,
  { paragraphs = false }: ConversionOptions = {}
): LineEdit[] {
  const numbering = new Numbering()
  const starts = new Map(items.map((item) => [item.start, item]))
  const last = Math.max(0, ...items.map((item) => item.end))
  const converted: Converted[] = []
  const edits: LineEdit[] = []

  const replace = (line: number, from: number, old: string, insert: string) => {
    if (old !== insert) edits.push({ line, from, to: from + old.length, insert })
  }
  /** Keeps a line apart from the text above it. */
  const separate = (line: number, quote: string) => {
    if (line > 0 && line < lines.length && !isBlank(lines[line - 1] ?? '') && !isBlank(lines[line] ?? ''))
      edits.push({ line, from: 0, to: 0, insert: `${quote.trimEnd()}\n` })
  }

  for (let line = items[0]?.start ?? 0; line < last; line += 1) {
    const text = lines[line] ?? ''
    const owner = ownerOf(converted, line, text)
    const by = owner ? owner.newColumn - owner.column : 0
    const item = starts.get(line)
    if (!item) {
      if (!owner || isBlank(text)) continue
      const { quote } = splitQuote(text, owner.quoteDepth)
      const indent = indentOf(text.slice(quote.length))
      replace(line, quote.length, indent, shifted(indent, by))
      continue
    }
    const parsed = parseLine(text)
    const indent = target === 'plain' && paragraphs ? '' : shifted(parsed.indent, by)
    const markers: Record<ListTarget, () => { list: string; box: string }> = {
      task: () => ({ list: '- ', box: parsed.done ? '[x] ' : '[ ] ' }),
      bullet: () => ({ list: '- ', box: '' }),
      ordered: () => ({ list: `${numbering.next(columnOf(parsed.indent))}. `, box: '' }),
      plain: () => ({ list: '', box: '' }),
    }
    const { list, box } = markers[target]()
    if (target === 'plain' && paragraphs) separate(line, parsed.quote)
    replace(line, parsed.quote.length, parsed.indent + parsed.marker, indent + list + box)
    converted.push({
      ...item,
      quoteDepth: parsed.quoteDepth,
      column: parsed.column,
      newColumn: columnOf(indent) + list.length,
    })
  }
  if (target === 'plain' && paragraphs && items[0]) {
    const next = splitQuote(lines[last] ?? '', parseLine(lines[items[0].start] ?? '').quoteDepth)
    separate(last, next.quote)
  }
  return edits
}

/**
 * Items made of the lines `selected`: the ones that start an item keep the
 * lines that belong to it, any other line with text becomes an item, except
 * what is inside a selected item (its next paragraph, its code).
 */
export function selectedItems(
  lines: readonly string[],
  items: readonly ItemLines[],
  selected: readonly number[]
): ItemLines[] {
  const chosen = new Set(selected)
  const starts = new Map(items.map((item) => [item.start, item]))
  const kept = items.filter((item) => chosen.has(item.start))
  const owners = kept.map((item) => {
    const { quoteDepth, column } = parseLine(lines[item.start] ?? '')
    return { ...item, quoteDepth, column, newColumn: column }
  })
  return selected.flatMap((line) => {
    const text = lines[line] ?? ''
    const item = starts.get(line)
    if (item) return [item]
    if (text.trim() === '' || ownerOf(owners, line, text)) return []
    return [{ start: line, end: line + 1 }]
  })
}

/** `body` with the edits made, for a text that is not in the editor. */
export function withLineEdits(lines: readonly string[], edits: readonly LineEdit[]): string {
  const result = [...lines]
  // From the end, so that the positions of the edits still to make hold.
  for (const { line, from, to, insert } of [...edits].reverse()) {
    const text = result[line] ?? ''
    result[line] = text.slice(0, from) + insert + text.slice(to)
  }
  return result.join('\n')
}
