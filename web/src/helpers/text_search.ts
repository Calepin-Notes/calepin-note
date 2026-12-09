import { foldText, foldWithOffsets, sourceIndex, type FoldedText } from './text_fold'

/**
 * Find in the preview (SPEC §8.3) and highlighted search results (SPEC
 * §8.5): occurrences of a query in a text, ignoring case, accents and the
 * kind of white space, as [start, end) offsets in the original text.
 */
export interface TextMatch {
  start: number
  end: number
}

/** A part of a text, marked or not (search results, palette, menus). */
export interface TextSegment {
  text: string
  match: boolean
}

/**
 * How a text is looked for: anywhere (`text`: find in the preview, quoted
 * phrases), as a whole word or as the start of a word (`prefix`: the word
 * being typed), like the note search index matches its words.
 */
export type MatchMode = 'text' | 'word' | 'prefix'

export interface SearchPattern {
  text: string
  mode: MatchMode
}

/** What separates the index's words (MiniSearch's default tokenizer). */
const separator = String.raw`[\n\r\p{Z}\p{P}]`
const syntax = /[.*+?^${}()|[\]\\]/g

function patternRegExp(needle: string, mode: MatchMode): RegExp {
  const start = mode === 'text' ? '' : `(?<=^|${separator})`
  const end = mode === 'word' ? `(?=$|${separator})` : ''
  return new RegExp(`${start}${needle.replace(syntax, String.raw`\$&`)}${end}`, 'gu')
}

/** Matches of a pattern in a folded text, as folded offsets (none for an empty pattern). */
export function foldedMatches(text: string, pattern: SearchPattern): TextMatch[] {
  const needle = foldText(pattern.text)
  if (needle === '') return []
  return Array.from(text.matchAll(patternRegExp(needle, pattern.mode)), (match) => ({
    start: match.index,
    end: match.index + match[0].length,
  }))
}

/** A folded match mapped back to the original text. */
export function sourceMatch(text: FoldedText, match: TextMatch): TextMatch {
  return { start: sourceIndex(text, match.start), end: sourceIndex(text, match.end) }
}

export function findMatches(text: string, query: string, mode: MatchMode = 'text'): TextMatch[] {
  const folded = foldWithOffsets(text)
  return foldedMatches(folded.folded, { text: query, mode }).map((match) => sourceMatch(folded, match))
}

/** Index of the match after (or before) the current one, wrapping around. */
export function stepMatch(current: number, count: number, delta: 1 | -1): number {
  if (count === 0) return -1
  return (((current + delta) % count) + count) % count
}
