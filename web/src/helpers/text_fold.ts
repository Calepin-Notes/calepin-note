/**
 * Text folding shared by every search of the app (note links, find in the
 * preview, note search, palette and menus): lower case, accents and other
 * combining marks removed, any white space as a plain space. Only marks go:
 * a Hangul syllable or a CJK character stays whole.
 */
export interface FoldedText {
  folded: string
  /** Index in the original text of each folded UTF-16 unit; `null` when they are the same. */
  offsets: readonly number[] | null
  /** Length of the original text (where an index past the folded text maps to). */
  sourceLength: number
}

const asciiOnly = /^[\x00-\x7f]*$/
const whiteSpace = /\s/g
const marks = /\p{M}/gu
/** A run of ASCII characters, another character with the marks following it, or stray marks. */
const pieces = /[\x00-\x7f]+|[^\x00-\x7f\p{M}]\p{M}*|\p{M}+/gsu

function foldAscii(text: string): string {
  return text.toLowerCase().replace(whiteSpace, ' ')
}

/** One character and its marks: the base letter only, recomposed (Hangul), lower case. */
function foldCharacter(text: string): string {
  const base = text.normalize('NFD').replace(marks, '').normalize('NFC')
  return base.toLowerCase().replace(marks, '').replace(whiteSpace, ' ')
}

function foldPiece(piece: string): string {
  return piece.charCodeAt(0) < 0x80 ? foldAscii(piece) : foldCharacter(piece)
}

/**
 * Folded text with the original index of each folded unit, so that a match
 * found in the folded text can be shown in the original one.
 */
export function foldWithOffsets(text: string): FoldedText {
  if (asciiOnly.test(text)) return { folded: foldAscii(text), offsets: null, sourceLength: text.length }
  const parts = Array.from(text.matchAll(pieces), (match) => ({
    start: match.index,
    source: match[0],
    folded: foldPiece(match[0]),
  }))
  const folded = parts.map((part) => part.folded).join('')
  // Offsets are only kept when some piece changed length (most texts never do).
  const sameLengths = parts.every((part) => part.folded.length === part.source.length)
  const offsets = sameLengths ? null : parts.flatMap(pieceOffsets)
  return { folded, offsets, sourceLength: text.length }
}

/** Original index of each unit of a folded piece: its own when the length is kept, else the piece's start. */
function pieceOffsets(part: { start: number; source: string; folded: string }): number[] {
  const sameLength = part.folded.length === part.source.length
  return Array.from({ length: part.folded.length }, (_, unit) => part.start + (sameLength ? unit : 0))
}

/** Folded text alone (see `foldWithOffsets`). */
export function foldText(text: string): string {
  return foldWithOffsets(text).folded
}

/** Index in the original text of an index in the folded one (its length included). */
export function sourceIndex(text: FoldedText, index: number): number {
  if (text.offsets === null) return Math.min(index, text.sourceLength)
  return text.offsets[index] ?? text.sourceLength
}
