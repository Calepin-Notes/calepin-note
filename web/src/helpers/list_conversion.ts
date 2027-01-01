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
  /** Its text starts with a block (code, heading, quote, list): a task's box there would break it. */
  startsWithBlock?: boolean
}

/** Past four spaces, a marker keeps one: the others belong to the code that starts the item. */
const itemMarker = /^([-*+]|\d{1,9}[.)])(\s(?=\s{4})|\s+|$)(\[[ xX]\](?:\s+|$))?/

/** What a line starts with: the space before each `>` mark, the marks, then the space before the text. */
interface Prefix {
  marks: { space: string; mark: string }[]
  indent: string
  /** Length of all the marks with their space, `indent` left out. */
  quoteLength: number
}

const columnOf = (space: string) =>
  [...space].reduce((at, char) => (char === '\t' ? at + 4 - (at % 4) : at + 1), 0)
const indentOf = (text: string) => /^\s*/.exec(text)?.[0] ?? ''

/**
 * Reads the `>` marks a line starts with, `depth` of them at most. However far
 * they are: in a list, a quote starts where the text of its item does.
 */
function readPrefix(line: string, depth = Number.POSITIVE_INFINITY): Prefix {
  const marks: Prefix['marks'] = []
  let quoteLength = 0
  while (marks.length < depth) {
    const [all = '', space = '', mark = ''] = /^(\s*)(>\s?)/.exec(line.slice(quoteLength)) ?? []
    if (!all) break
    marks.push({ space, mark })
    quoteLength += all.length
  }
  return { marks, indent: indentOf(line.slice(quoteLength)), quoteLength }
}

interface ParsedLine {
  prefix: Prefix
  /** Everything replaced by the new marker, the task's box included. */
  marker: string
  kind: ListKind | null
  done: boolean
  /** Column of the item's text, where the lines that belong to it start. */
  column: number
}

function parseLine(line: string): ParsedLine {
  const prefix = readPrefix(line)
  const { indent, quoteLength } = prefix
  const match = itemMarker.exec(line.slice(quoteLength + indent.length))
  if (!match) {
    // A heading or a quote becomes an item too: its marker goes.
    const other = splitLine(line)
    return {
      prefix: { marks: [], indent: other.indent, quoteLength: 0 },
      marker: other.marker,
      kind: null,
      done: false,
      column: columnOf(other.indent),
    }
  }
  const [marker, bullet = '', space = '', box = ''] = match
  const listKind = /\d/.test(bullet) ? 'ordered' : 'bullet'
  return {
    prefix,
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

/** Numbers of the ordered items, counted per level: quotes first, then indentation. */
class Numbering {
  private readonly levels: { quoteDepth: number; indent: number; count: number }[] = []

  next(quoteDepth: number, indent: number): number {
    const isDeeper = (level: { quoteDepth: number; indent: number }) =>
      level.quoteDepth > quoteDepth || (level.quoteDepth === quoteDepth && level.indent > indent)
    let last = this.levels.at(-1)
    while (last && isDeeper(last)) {
      this.levels.pop()
      last = this.levels.at(-1)
    }
    if (last?.quoteDepth === quoteDepth && last.indent === indent) return (last.count += 1)
    this.levels.push({ quoteDepth, indent, count: 1 })
    return 1
  }
}

const isBlank = (line: string) => line.replace(/^[\s>]*/, '') === ''

/** Where the text of an item starts, after the marks of the quotes it is in. */
interface ItemText extends ItemLines {
  quoteDepth: number
  column: number
}

/** An item already converted: how far the lines that belong to it move. */
interface Converted extends ItemText {
  newColumn: number
}

/** `indent` moved by `by` columns; tabs are kept, they already reach further than any marker. */
function shifted(indent: string, by: number): string {
  if (by >= 0) return ' '.repeat(by) + indent
  const spaces = /^ */.exec(indent)?.[0].length ?? 0
  return indent.slice(Math.min(spaces, -by))
}

/** Whether a space `column` wide, after `quoteDepth` marks, puts what follows in the item's text. */
const holds = (item: ItemText, quoteDepth: number, column: number) =>
  item.quoteDepth === quoteDepth && column >= item.column

/** Whether a line belongs to the text of an item: lazy lines, less indented than it, do not. */
function belongsTo(item: ItemText, line: number, text: string): boolean {
  if (line <= item.start || line >= item.end) return false
  const { marks, indent } = readPrefix(text, item.quoteDepth)
  return holds(item, marks.length, columnOf(indent))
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
  /** Items converted that the current line is in, from the outermost. */
  let around: Converted[] = []
  const edits: LineEdit[] = []

  const replace = (line: number, from: number, old: string, insert: string) => {
    if (old !== insert) edits.push({ line, from, to: from + old.length, insert })
  }
  /** The space at a level of quotes, moved with the innermost item it is in. */
  const moved = (space: string, quoteDepth: number) => {
    const column = columnOf(space)
    const owner = around.findLast((item) => holds(item, quoteDepth, column))
    return owner ? shifted(space, owner.newColumn - owner.column) : space
  }
  /** Keeps a line apart from the text above it, in the quotes both are in. */
  const separate = (line: number, marks: Prefix['marks']) => {
    const above = lines[line - 1] ?? ''
    if (line >= lines.length || isBlank(above) || isBlank(lines[line] ?? '')) return
    const shared = marks.slice(0, readPrefix(above, marks.length).marks.length)
    const quote = shared.map(({ space, mark }, depth) => moved(space, depth) + mark).join('')
    edits.push({ line, from: 0, to: 0, insert: `${quote.trimEnd()}\n` })
  }

  for (let line = items[0]?.start ?? 0; line < last; line += 1) {
    const text = lines[line] ?? ''
    around = around.filter((item) => line < item.end)
    const item = starts.get(line)
    if (!item && around.length === 0) continue
    const parsed = item && parseLine(text)
    const depth = Math.max(...around.map((outer) => outer.quoteDepth))
    const { marks, indent, quoteLength } = parsed?.prefix ?? readPrefix(text, depth)
    if (parsed && target === 'plain' && paragraphs) separate(line, marks)
    let from = 0
    for (const [level, { space, mark }] of marks.entries()) {
      replace(line, from, space, moved(space, level))
      from += space.length + mark.length
    }
    if (!parsed) {
      if (text.slice(quoteLength).trim() !== '')
        replace(line, quoteLength, indent, moved(indent, marks.length))
      continue
    }
    const newIndent = target === 'plain' && paragraphs ? '' : moved(indent, marks.length)
    const taskBox = parsed.done ? '[x] ' : '[ ] '
    const markers: Record<ListTarget, () => { list: string; box: string }> = {
      task: () => ({ list: '- ', box: item.startsWithBlock ? '' : taskBox }),
      bullet: () => ({ list: '- ', box: '' }),
      ordered: () => ({ list: `${numbering.next(marks.length, columnOf(indent))}. `, box: '' }),
      plain: () => ({ list: '', box: '' }),
    }
    const { list, box } = markers[target]()
    replace(line, quoteLength, indent + parsed.marker, newIndent + list + box)
    around.push({
      ...item,
      quoteDepth: marks.length,
      column: parsed.column,
      newColumn: columnOf(newIndent) + list.length,
    })
  }
  if (target === 'plain' && paragraphs && items[0]) {
    around = []
    const { marks } = parseLine(lines[items[0].start] ?? '').prefix
    separate(last, readPrefix(lines[last] ?? '', marks.length).marks)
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
    const { prefix, column } = parseLine(lines[item.start] ?? '')
    return { ...item, quoteDepth: prefix.marks.length, column }
  })
  return selected.flatMap((line) => {
    const text = lines[line] ?? ''
    const item = starts.get(line)
    if (item) return [item]
    if (text.trim() === '' || owners.some((owner) => belongsTo(owner, line, text))) return []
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
