/** One line of a line diff: kept, only in the new text, or only in the old one. */
export interface DiffLine {
  kind: 'same' | 'added' | 'removed'
  text: string
}

/**
 * Largest edit distance (lines added plus removed, after trimming the
 * common start and end) computed by the Myers diff. Its cost is
 * O((N + M) · D) in time and O(D²) in memory (about 4 MB at the cap);
 * beyond this distance the
 * changed middle part is shown as removed then added (still correct, just
 * less precise), so two very different huge notes never freeze the tab.
 */
export const maxEditDistance = 1_000

/** Unchanged lines kept around each change when folding. */
export const diffContextLines = 3

function splitLines(text: string): string[] {
  return text === '' ? [] : text.replace(/\r\n?/g, '\n').split('\n')
}

function commonPrefixLength(a: readonly string[], b: readonly string[]): number {
  const limit = Math.min(a.length, b.length)
  let index = 0
  while (index < limit && a[index] === b[index]) index += 1
  return index
}

function commonSuffixLength(a: readonly string[], b: readonly string[], prefix: number): number {
  const limit = Math.min(a.length, b.length) - prefix
  let length = 0
  while (length < limit && a[a.length - 1 - length] === b[b.length - 1 - length]) length += 1
  return length
}

/** Frontier of the Myers search: furthest x on each diagonal k (offset by `maxDistance + 1`). */
interface Frontier {
  v: Int32Array
  offset: number
}

/** Whether the path to diagonal k comes down from k + 1 (an insertion) rather than from k - 1. */
function fromAbove({ v, offset }: Frontier, k: number, d: number): boolean {
  return k === -d || (k !== d && (v[offset + k - 1] as number) < (v[offset + k + 1] as number))
}

/**
 * Myers' greedy search: the frontier before each step d, until both texts
 * are consumed; null when the edit distance exceeds `maxDistance`.
 */
function searchEdits(a: readonly string[], b: readonly string[], maxDistance: number): Frontier[] | null {
  const offset = maxDistance + 1
  const frontier: Frontier = { v: new Int32Array(2 * offset + 1), offset }
  const trace: Frontier[] = []
  for (let d = 0; d <= maxDistance; d += 1) {
    // Only diagonals -(d + 1)..d + 1 are read when walking back from step d.
    trace.push({ v: frontier.v.slice(offset - d - 1, offset + d + 2), offset: d + 1 })
    for (let k = -d; k <= d; k += 2) {
      let x = fromAbove(frontier, k, d)
        ? (frontier.v[offset + k + 1] as number)
        : (frontier.v[offset + k - 1] as number) + 1
      let y = x - k
      while (x < a.length && y < b.length && a[x] === b[y]) {
        x += 1
        y += 1
      }
      frontier.v[offset + k] = x
      if (x >= a.length && y >= b.length) return trace
    }
  }
  return null
}

/** Walks the trace back from the end: removals come before additions within a change. */
function backtrack(a: readonly string[], b: readonly string[], trace: readonly Frontier[]): DiffLine[] {
  const reversed: DiffLine[] = []
  let [x, y] = [a.length, b.length]
  for (let d = trace.length - 1; d >= 0; d -= 1) {
    const frontier = trace[d] as Frontier
    const k = x - y
    const previousK = fromAbove(frontier, k, d) ? k + 1 : k - 1
    const previousX = frontier.v[frontier.offset + previousK] as number
    const previousY = previousX - previousK
    while (x > previousX && y > previousY) {
      reversed.push({ kind: 'same', text: a[x - 1] as string })
      x -= 1
      y -= 1
    }
    if (d === 0) break
    reversed.push(
      x === previousX
        ? { kind: 'added', text: b[y - 1] as string }
        : { kind: 'removed', text: a[x - 1] as string }
    )
    ;[x, y] = [previousX, previousY]
  }
  return reversed.reverse()
}

function diffMiddle(a: readonly string[], b: readonly string[]): DiffLine[] {
  const trace = searchEdits(a, b, Math.min(maxEditDistance, a.length + b.length))
  if (trace) return backtrack(a, b, trace)
  return [
    ...a.map((text): DiffLine => ({ kind: 'removed', text })),
    ...b.map((text): DiffLine => ({ kind: 'added', text })),
  ]
}

/**
 * Line diff from `before` to `after` (Myers' shortest edit script, after
 * trimming the common start and end). Line endings are normalised.
 */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = splitLines(before)
  const b = splitLines(after)
  const prefix = commonPrefixLength(a, b)
  const suffix = commonSuffixLength(a, b, prefix)
  const same = (text: string): DiffLine => ({ kind: 'same', text })
  return [
    ...a.slice(0, prefix).map(same),
    ...diffMiddle(a.slice(prefix, a.length - suffix), b.slice(prefix, b.length - suffix)),
    ...a.slice(a.length - suffix).map(same),
  ]
}

/** Whether a diff has any change. */
export function hasChanges(lines: readonly DiffLine[]): boolean {
  return lines.some((line) => line.kind !== 'same')
}

/** A shown line, or a run of unchanged lines folded away (`start`: index of its first line). */
export type DiffItem =
  | { kind: 'line'; index: number; line: DiffLine }
  | { kind: 'fold'; start: number; count: number; lines: DiffLine[] }

/** Indexes of the lines within `context` lines of a change. */
function visibleIndexes(lines: readonly DiffLine[], context: number): Set<number> {
  return new Set(
    lines.flatMap((line, index) =>
      line.kind === 'same'
        ? []
        : Array.from({ length: 2 * context + 1 }, (_, offset) => index - context + offset)
    )
  )
}

interface Segment {
  visible: boolean
  entries: { line: DiffLine; index: number }[]
}

/** Consecutive lines grouped by visibility, in one pass. */
function segmentsOf(lines: readonly DiffLine[], visible: ReadonlySet<number>): Segment[] {
  return lines.reduce<Segment[]>((segments, line, index) => {
    const isVisible = visible.has(index)
    const last = segments.at(-1)
    if (last?.visible === isVisible) last.entries.push({ line, index })
    else segments.push({ visible: isVisible, entries: [{ line, index }] })
    return segments
  }, [])
}

/**
 * Folds the unchanged runs of a diff, keeping `context` lines around each
 * change; a run of a single line is shown rather than folded.
 */
export function foldDiff(lines: readonly DiffLine[], context = diffContextLines): DiffItem[] {
  return segmentsOf(lines, visibleIndexes(lines, context)).flatMap(({ visible, entries }): DiffItem[] => {
    const [first] = entries
    if (!first) return []
    if (visible || entries.length === 1)
      return entries.map(({ line, index }) => ({ kind: 'line', index, line }))
    return [
      { kind: 'fold', start: first.index, count: entries.length, lines: entries.map(({ line }) => line) },
    ]
  })
}
