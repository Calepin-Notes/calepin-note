import { foldText, foldWithOffsets, sourceIndex } from './text_fold'

/**
 * Find in the preview (SPEC §8.3) and highlighted search results (SPEC
 * §8.5): occurrences of a query in a text, ignoring case, accents and the
 * kind of white space, as [start, end) offsets in the original text.
 */
export interface TextMatch {
  start: number
  end: number
}

export function findMatches(text: string, query: string): TextMatch[] {
  const needle = foldText(query)
  if (needle === '') return []
  const folded = foldWithOffsets(text)
  const matches: TextMatch[] = []
  const at = (index: number) => sourceIndex(folded, index)
  for (
    let index = folded.folded.indexOf(needle);
    index >= 0;
    index = folded.folded.indexOf(needle, index + needle.length)
  ) {
    matches.push({ start: at(index), end: at(index + needle.length) })
  }
  return matches
}

/** Index of the match after (or before) the current one, wrapping around. */
export function stepMatch(current: number, count: number, delta: 1 | -1): number {
  if (count === 0) return -1
  return (((current + delta) % count) + count) % count
}
