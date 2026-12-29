import { fencedLines } from '@calepin/shared'

/**
 * Keeps ordered lists numbered (SPEC §8.2): after an edit, each item of a
 * list takes the number of the item before it plus one, the first item
 * keeping its own number. Items are grouped by indentation, so nested
 * lists are numbered on their own. Fenced code is left alone.
 */
export interface LineEdit {
  /** 0-based line index. */
  line: number
  from: number
  to: number
  insert: string
}

interface OrderedItem {
  indent: number
  numberStart: number
  numberText: string
}

const orderedItem = /^(\s*(?:>\s*)*)(\d{1,9})[.)]\s/
const listItem = /^\s*(?:>\s*)*(?:[-*+]|\d{1,9}[.)])\s/

function parseItem(text: string): OrderedItem | null {
  const match = orderedItem.exec(text)
  if (!match?.[2]) return null
  const prefix = match[1] ?? ''
  return { indent: indentOf(text), numberStart: prefix.length, numberText: match[2] }
}

function indentOf(text: string): number {
  return text.length - text.trimStart().length
}

/**
 * Whether a line ends every list around it: a non-blank, non-indented line
 * that is not a list item (a paragraph, a heading, a fence…).
 */
function breaksLists(text: string): boolean {
  return text.trim() !== '' && indentOf(text) === 0 && !listItem.test(text)
}

/** Next number per indentation level, as the scan goes down the lines. */
class ListCounters {
  private readonly counters = new Map<number, number>()

  reset(): void {
    this.counters.clear()
  }

  /** Forgets the lists nested deeper than a line. */
  closeDeeperThan(indent: number): void {
    for (const level of [...this.counters.keys()]) {
      if (level > indent) this.counters.delete(level)
    }
  }

  /** Number of an ordered item; a bullet item at the same level ends the list. */
  take(indent: number, item: OrderedItem | null, isBullet: boolean): number | null {
    if (!item) {
      if (isBullet) this.counters.delete(indent)
      return null
    }
    const number = this.counters.get(indent) ?? Number(item.numberText)
    this.counters.set(indent, number + 1)
    return number
  }
}

/**
 * For each line, whether it belongs to a fenced code block. The fence of an
 * item's code is indented with the item, by a tab too: up to three
 * characters are taken off first.
 */
function codeLines(lines: readonly string[]): boolean[] {
  return fencedLines(lines.map((text) => (indentOf(text) < 4 ? text.trimStart() : text)))
}

/**
 * Number expected for each ordered item, by line. A plain loop: the scan
 * carries the counters from one line to the next.
 */
function expectedNumbers(lines: readonly string[]): Map<number, number> {
  const expected = new Map<number, number>()
  const counters = new ListCounters()
  const inCode = codeLines(lines)
  for (const [line, text] of lines.entries()) {
    // Read the same in code: a non-indented line there is out of any item.
    if (breaksLists(text)) {
      counters.reset()
      continue
    }
    if (inCode[line]) {
      // Only the opening fence tells where the block sits among the lists.
      if (!inCode[line - 1]) counters.closeDeeperThan(indentOf(text))
      continue
    }
    counters.closeDeeperThan(indentOf(text))
    const number = counters.take(indentOf(text), parseItem(text), listItem.test(text))
    if (number !== null) expected.set(line, number)
  }
  return expected
}

/** Whether a line is a list item (bullet or ordered), the only lines an edit renumbers around. */
export function isListLine(text: string): boolean {
  return listItem.test(text)
}

/**
 * Edits that renumber the ordered lists of `lines`, limited to the lines of
 * `within` when given (the whole text is still scanned, so fenced code is
 * always recognized).
 */
export function renumberEdits(lines: readonly string[], within?: { start: number; end: number }): LineEdit[] {
  const inRange = (line: number) => !within || (line >= within.start && line <= within.end)
  return [...expectedNumbers(lines)].flatMap(([line, number]) => {
    const item = parseItem(lines[line] ?? '')
    if (!item || !inRange(line) || Number(item.numberText) === number) return []
    const to = item.numberStart + item.numberText.length
    return [{ line, from: item.numberStart, to, insert: String(number) }]
  })
}

/**
 * Lines to look at around an edit: from the start of the block holding
 * `first` to the end of the block holding `last` (blocks end at a breaking
 * line, see `breaksLists`). Keeps renumbering cheap in long notes.
 */
export function listRegion(lines: readonly string[], first: number, last: number): { start: number; end: number } {
  let start = Math.max(first, 0)
  while (start > 0 && !breaksLists(lines[start - 1] ?? '')) start -= 1
  let end = Math.min(last, lines.length - 1)
  while (end < lines.length - 1 && !breaksLists(lines[end + 1] ?? '')) end += 1
  return { start, end }
}
