/**
 * Fenced code blocks of a Markdown body, read line by line as CommonMark
 * does. A fence is indented from the content of the list item that holds it,
 * so the code of a deeply nested item is found too.
 */

const fence = /^(`{3,}|~{3,})/
const closingFence = /^(`{3,}|~{3,})[ \t]*$/
const listMarker = /^(?:[-*+]|\d{1,9}[.)])(?=[ \t]|$)/
/** `* * *`: a separator, not three nested items. */
const separator = /^(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,})$/

/** From this indentation on, a line opens no block: it is indented code. */
const codeIndent = 4
const tabStop = 4

/** The fence that opened a code block: its character and how many of them. */
export interface OpenFence {
  char: string
  length: number
}

/** What a line is to the fenced code block it belongs to. */
export type FenceRole = 'opening' | 'content' | 'closing'

/** What is left of a line after its indentation, and the column it starts at. */
interface Rest {
  text: string
  column: number
}

interface FenceScan {
  roles: (FenceRole | null)[]
  /** Column of the content of each list item around the line, outermost first. */
  items: number[]
  /** The block being read, and the column its item's content starts at. */
  open: { fence: OpenFence; base: number } | null
}

/** Skips the spaces and tabs at the start of `text`, which starts at `column`. */
function skipIndent(text: string, column: number): Rest {
  const length = /^[ \t]*/.exec(text)?.[0].length ?? 0
  const end = [...text.slice(0, length)].reduce(
    (at, char) => (char === '\t' ? at + tabStop - (at % tabStop) : at + 1),
    column
  )
  return { text: text.slice(length), column: end }
}

/**
 * The fence that `text` (a line without its indentation) opens, `null` when
 * it opens none. As in CommonMark, the info string of a backtick fence holds
 * no backtick (it is inline code then).
 */
export function openingFence(text: string): OpenFence | null {
  const marker = fence.exec(text)?.[1] ?? ''
  const char = marker.charAt(0)
  if (!marker || (char === '`' && text.slice(marker.length).includes('`'))) return null
  return { char, length: marker.length }
}

/**
 * Whether `text` (a line without its indentation) closes the block opened by
 * `open` (CommonMark): the same character, at least as many of them, and
 * nothing after but spaces. A `~~~` line inside a backtick block is code,
 * not a fence.
 */
export function closesFence(text: string, open: OpenFence): boolean {
  const marker = closingFence.exec(text)?.[1] ?? ''
  return marker.charAt(0) === open.char && marker.length >= open.length
}

/** Column of the content of the innermost item, 0 outside any list. */
function contentColumn(items: readonly number[]): number {
  return items.at(-1) ?? 0
}

/**
 * Enters the items a line starts (`- 1. text` starts two) and returns what
 * follows their markers. Changes `items` in place.
 */
function enterItems(line: Rest, items: number[]): Rest {
  if (separator.test(line.text)) return line
  let rest = line
  for (;;) {
    const marker =
      rest.column - contentColumn(items) < codeIndent ? listMarker.exec(rest.text) : null
    if (!marker) return rest
    const end = rest.column + marker[0].length
    const content = skipIndent(rest.text.slice(marker[0].length), end)
    // An empty item, or one starting with indented code: its content is one space after the marker.
    const isPadded = content.text !== '' && content.column - end <= codeIndent
    items.push(isPadded ? content.column : end + 1)
    rest = content
  }
}

/** Role of a line in the block being read, `null` when the line is already out of it. */
function roleInBlock(line: Rest, open: NonNullable<FenceScan['open']>): FenceRole | null {
  if (line.text === '') return 'content'
  // Less indented than the item's content: the item ends, and its code with it.
  if (line.column < open.base) return null
  const isClosing = line.column - open.base < codeIndent && closesFence(line.text, open.fence)
  return isClosing ? 'closing' : 'content'
}

/** Reads a line out of any code block: the items it ends and starts, the fence it opens. */
function scanBlockStart(line: Rest, scan: FenceScan): FenceRole | null {
  if (line.text === '') return null
  while (contentColumn(scan.items) > line.column) scan.items.pop()
  const rest = enterItems(line, scan.items)
  const base = contentColumn(scan.items)
  const opened = rest.column - base < codeIndent ? openingFence(rest.text) : null
  scan.open = opened && { fence: opened, base }
  return opened && 'opening'
}

function scanLine(scan: FenceScan, text: string): FenceScan {
  const line = skipIndent(text.endsWith('\r') ? text.slice(0, -1) : text, 0)
  const inBlock = scan.open && roleInBlock(line, scan.open)
  if (inBlock !== 'content') scan.open = null
  // Changed in place: copying the lists on every line would be quadratic on long notes.
  scan.roles.push(inBlock ?? scanBlockStart(line, scan))
  return scan
}

/** For each line, its role in a fenced code block, `null` outside of them. */
export function fenceRoles(lines: readonly string[]): (FenceRole | null)[] {
  return lines.reduce(scanLine, { roles: [], items: [], open: null }).roles
}

/** For each line, whether it belongs to a fenced code block (its fences included). */
export function fencedLines(lines: readonly string[]): boolean[] {
  return fenceRoles(lines).map((role) => role !== null)
}
