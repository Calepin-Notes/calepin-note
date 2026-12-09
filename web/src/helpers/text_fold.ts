/**
 * Text folding shared by every search of the app (note links, find in the
 * preview, note search, palette and menus): lower case, accents and other
 * combining marks removed, any run of white space as one plain space (as
 * the search query does). Only marks go: a Hangul syllable or a CJK
 * character stays whole.
 */
export interface FoldedText {
  folded: string
  /**
   * How folded indexes map to the original text, `null` when they are the
   * same. Kept as runs (not one entry per unit): most notes have a few
   * blank lines or accents, and thousands of them are folded at once.
   */
  runs: readonly OffsetRun[] | null
  /** Length of the original text (where an index past the folded text maps to). */
  sourceLength: number
}

/** From the folded index `folded` on: units in step with the original (`linear`), or all at `source`. */
export interface OffsetRun {
  folded: number
  source: number
  linear: boolean
}

interface Piece {
  start: number
  source: string
  folded: string
}

const asciiOnly = /^[\x00-\x7f]*$/
const whiteSpace = /\s/g
const whiteSpaceRun = /\s\s/
const marks = /\p{M}/gu
/** White space, a run of other ASCII characters, another character with its marks, or stray marks. */
const pieces = /\s+|[\x00-\x08\x0e-\x1f\x21-\x7f]+|[^\x00-\x7f\p{M}]\p{M}*|\p{M}+/gsu

/** One character and its marks: the base letter only, recomposed (Hangul), lower case. */
function foldCharacter(text: string): string {
  const base = text.normalize('NFD').replace(marks, '').normalize('NFC')
  return base.toLowerCase().replace(marks, '')
}

function foldPiece(piece: string): string {
  if (/^\s/.test(piece)) return ' '
  return piece.charCodeAt(0) < 0x80 ? piece.toLowerCase() : foldCharacter(piece)
}

/** Adds a piece's run, merged into the previous one when both stay in step with the same shift. */
function addRun(runs: OffsetRun[], piece: Piece, position: number): OffsetRun[] {
  const linear = piece.folded.length === piece.source.length
  const last = runs.at(-1)
  const inStep = last?.linear && last.source - last.folded === piece.start - position
  if (linear && inStep) return runs
  runs.push({ folded: position, source: piece.start, linear })
  return runs
}

function toRuns(parts: readonly Piece[]): OffsetRun[] {
  return parts.reduce(
    (state, piece) => ({
      runs: addRun(state.runs, piece, state.position),
      position: state.position + piece.folded.length,
    }),
    { runs: [] as OffsetRun[], position: 0 }
  ).runs
}

/**
 * Folded text with the way back to the original indexes, so that a match
 * found in the folded text can be shown in the original one.
 */
export function foldWithOffsets(text: string): FoldedText {
  if (asciiOnly.test(text) && !whiteSpaceRun.test(text)) {
    return { folded: text.toLowerCase().replace(whiteSpace, ' '), runs: null, sourceLength: text.length }
  }
  const parts = Array.from(text.matchAll(pieces), (match) => ({
    start: match.index,
    source: match[0],
    folded: foldPiece(match[0]),
  }))
  const folded = parts.map((part) => part.folded).join('')
  // Runs are only kept when some piece changed length.
  const sameLengths = parts.every((part) => part.folded.length === part.source.length)
  return { folded, runs: sameLengths ? null : toRuns(parts), sourceLength: text.length }
}

/** Folded text alone (see `foldWithOffsets`). */
export function foldText(text: string): string {
  return foldWithOffsets(text).folded
}

/** Last run starting at or before a folded index (binary search). */
function runAt(runs: readonly OffsetRun[], index: number): OffsetRun {
  let low = 0
  let high = runs.length - 1
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if ((runs[middle] as OffsetRun).folded <= index) low = middle
    else high = middle - 1
  }
  return runs[low] as OffsetRun
}

/** Index in the original text of an index in the folded one (its length included). */
export function sourceIndex(text: FoldedText, index: number): number {
  if (text.runs === null) return Math.min(index, text.sourceLength)
  if (index >= text.folded.length) return text.sourceLength
  const run = runAt(text.runs, index)
  return run.linear ? run.source + index - run.folded : run.source
}
