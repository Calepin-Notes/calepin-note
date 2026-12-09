import { plainTextLine } from './note_text'
import {
  findMatches,
  foldedMatches,
  type SearchPattern,
  type TextMatch,
  type TextSegment,
} from './text_search'
import { foldText, foldWithOffsets, sourceIndex, type FoldedText } from './text_fold'

/**
 * Text side of the note search (SPEC §8.5): phrase matching, the snippet
 * shown under a result and the highlighted parts of a text. Every part
 * folds texts the same way (`text_fold`) and matches words like the index
 * (`SearchPattern`), so what is highlighted is what matched.
 */

/** Whether a folded text holds a phrase (case, accents and kind of spaces ignored). */
export function containsPhrase(foldedText: string, phrase: string): boolean {
  const needle = foldText(phrase)
  return needle !== '' && foldedText.includes(needle)
}

/** Offset in the original text of the first match of any of the patterns, or -1. */
export function firstMatchIndex(text: FoldedText, patterns: readonly SearchPattern[]): number {
  const starts = patterns.flatMap((pattern) => foldedMatches(text.folded, pattern).slice(0, 1))
  if (starts.length === 0) return -1
  return sourceIndex(text, Math.min(...starts.map((match) => match.start)))
}

/** Start of the snippet: on a word boundary unless the match is near the beginning. */
function snippetStart(text: string, index: number, radius: number): number {
  const rough = Math.max(0, index - radius)
  if (rough === 0) return 0
  const space = text.slice(rough, index).search(/\s/)
  return space < 0 ? rough : rough + space + 1
}

/**
 * One line of the body's plain text (no Markdown markup) around its first
 * match, with an ellipsis where it was cut; `null` when the text holds
 * none of the patterns.
 */
export function matchSnippet(body: string, patterns: readonly SearchPattern[], radius = 40): string | null {
  const text = plainTextLine(body)
  const index = firstMatchIndex(foldWithOffsets(text), patterns)
  if (index < 0) return null
  const from = snippetStart(text, index, radius)
  const to = Math.min(text.length, index + radius * 3)
  return `${from > 0 ? '…' : ''}${text.slice(from, to).trim()}${to < text.length ? '…' : ''}`
}

function mergeRanges(ranges: readonly TextMatch[]): TextMatch[] {
  return ranges
    .toSorted((a, b) => a.start - b.start)
    .reduce<TextMatch[]>((merged, range) => {
      const last = merged.at(-1)
      if (last && range.start <= last.end) {
        last.end = Math.max(last.end, range.end)
        return merged
      }
      return [...merged, { ...range }]
    }, [])
}

/**
 * Splits a text into highlighted and plain parts for the given patterns
 * (case and accents ignored; overlapping matches merged).
 */
export function highlightSegments(text: string, patterns: readonly SearchPattern[]): TextSegment[] {
  const ranges = mergeRanges(patterns.flatMap((pattern) => findMatches(text, pattern.text, pattern.mode)))
  const bounds = [0, ...ranges.flatMap(({ start, end }) => [start, end]), text.length]
  return bounds
    .slice(0, -1)
    .map((start, index) => ({ text: text.slice(start, bounds[index + 1]), match: index % 2 === 1 }))
    .filter((segment) => segment.text !== '')
}
