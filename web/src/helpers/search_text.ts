import { findMatches } from './text_search'

/**
 * Text side of the note search (SPEC §8.5): phrase matching, the snippet
 * shown under a result and the highlighted parts of a text.
 */
export interface TextSegment {
  text: string
  match: boolean
}

/** One unit in, one unit out (`İ`.toLowerCase() would give two). */
function foldUnit(unit: string): string {
  return unit.normalize('NFD').charAt(0).toLowerCase().charAt(0) || unit
}

/**
 * Lower case without accents and with every white space as a plain space,
 * keeping one UTF-16 unit per unit: an index in the folded text is the same
 * index in the original (unlike `foldText`, which may shorten it).
 */
export function foldKeepingOffsets(text: string): string {
  return text
    .replace(/\s/g, ' ')
    .replace(/[A-Z]/g, (letter) => letter.toLowerCase())
    .replace(/[\u00c0-\ud7ff\ue000-\uffff]/g, foldUnit)
}

/** Whether a folded text holds a phrase (case, accents and kind of spaces ignored). */
export function containsPhrase(foldedText: string, phrase: string): boolean {
  const needle = foldKeepingOffsets(phrase)
  return needle !== '' && foldedText.includes(needle)
}

/** Offset of the first occurrence of any of the terms, or -1. */
export function firstMatchIndex(foldedText: string, terms: readonly string[]): number {
  return terms
    .map((term) => foldKeepingOffsets(term))
    .filter((needle) => needle !== '')
    .map((needle) => foldedText.indexOf(needle))
    .filter((index) => index >= 0)
    .reduce((first, index) => (first < 0 ? index : Math.min(first, index)), -1)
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
  foldedBody: string,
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
