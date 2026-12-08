import { foldText } from './note_link_query'

/**
 * Find in the preview (SPEC §8.3): occurrences of a query in a text,
 * ignoring case and accents, as [start, end) offsets.
 */
export interface TextMatch {
  start: number
  end: number
}

/**
 * Folding removes combining marks, so offsets are mapped back to the
 * original text through the index of each folded character.
 */
function foldWithOffsets(text: string): { folded: string; offsets: number[] } {
  const chars = [...text.matchAll(/./gsu)].flatMap((match) =>
    // One entry per UTF-16 unit, so that string indexes of `folded` map directly.
    foldText(match[0])
      .split('')
      .map((folded) => ({ folded, start: match.index }))
  )
  return { folded: chars.map(({ folded }) => folded).join(''), offsets: chars.map(({ start }) => start) }
}

export function findMatches(text: string, query: string): TextMatch[] {
  const needle = foldText(query)
  if (needle === '') return []
  const isAscii = /^[\x20-\x7e]*$/.test(text)
  const { folded, offsets } = isAscii
    ? { folded: text.toLowerCase(), offsets: [] as number[] }
    : foldWithOffsets(text)
  const at = (index: number) => (isAscii ? index : (offsets[index] ?? text.length))
  const matches: TextMatch[] = []
  for (let index = folded.indexOf(needle); index >= 0; index = folded.indexOf(needle, index + needle.length)) {
    matches.push({ start: at(index), end: at(index + needle.length) })
  }
  return matches
}

/** Index of the match after (or before) the current one, wrapping around. */
export function stepMatch(current: number, count: number, delta: 1 | -1): number {
  if (count === 0) return -1
  return (((current + delta) % count) + count) % count
}
