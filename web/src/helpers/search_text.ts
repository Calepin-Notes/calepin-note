import { findMatches } from './text_search'
import { foldText, sourceIndex, type FoldedText } from './text_fold'

/**
 * Text side of the note search (SPEC §8.5): phrase matching, the snippet
 * shown under a result and the highlighted parts of a text. Every part
 * folds texts the same way (`text_fold`), so what matches is highlighted.
 */
export interface TextSegment {
  text: string
  match: boolean
}

/** Whether a folded text holds a phrase (case, accents and kind of spaces ignored). */
export function containsPhrase(foldedText: string, phrase: string): boolean {
  const needle = foldText(phrase)
  return needle !== '' && foldedText.includes(needle)
}

/** Offset in the original text of the first occurrence of any of the terms, or -1. */
export function firstMatchIndex(text: FoldedText, terms: readonly string[]): number {
  const first = terms
    .map((term) => foldText(term))
    .filter((needle) => needle !== '')
    .map((needle) => text.folded.indexOf(needle))
    .filter((index) => index >= 0)
    .reduce((earliest, index) => (earliest < 0 ? index : Math.min(earliest, index)), -1)
  return first < 0 ? -1 : sourceIndex(text, first)
}

/** Start of the snippet: on a word boundary unless the match is near the beginning. */
function snippetStart(body: string, index: number, radius: number): number {
  const rough = Math.max(0, index - radius)
  if (rough === 0) return 0
  const space = body.slice(rough, index).search(/\s/)
  return space < 0 ? rough : rough + space + 1
}

/**
 * One line of the body around its first match, with an ellipsis where it
 * was cut; `null` when the body holds none of the terms.
 */
export function matchSnippet(
  body: string,
  foldedBody: FoldedText,
  terms: readonly string[],
  radius = 40
): string | null {
  const index = firstMatchIndex(foldedBody, terms)
  if (index < 0) return null
  const from = snippetStart(body, index, radius)
  const to = Math.min(body.length, index + radius * 3)
  const text = body.slice(from, to).replace(/\s+/g, ' ').trim()
  return `${from > 0 ? '…' : ''}${text}${to < body.length ? '…' : ''}`
}

interface Range {
  start: number
  end: number
}

function mergeRanges(ranges: readonly Range[]): Range[] {
  return ranges
    .toSorted((a, b) => a.start - b.start)
    .reduce<Range[]>((merged, range) => {
      const last = merged.at(-1)
      if (last && range.start <= last.end) {
        last.end = Math.max(last.end, range.end)
        return merged
      }
      return [...merged, { ...range }]
    }, [])
}

/**
 * Splits a text into highlighted and plain parts for the given terms
 * (case and accents ignored; overlapping matches merged).
 */
export function highlightSegments(text: string, terms: readonly string[]): TextSegment[] {
  const ranges = mergeRanges(terms.flatMap((term) => findMatches(text, term)))
  const bounds = [0, ...ranges.flatMap(({ start, end }) => [start, end]), text.length]
  return bounds
    .slice(0, -1)
    .map((start, index) => ({ text: text.slice(start, bounds[index + 1]), match: index % 2 === 1 }))
    .filter((segment) => segment.text !== '')
}
