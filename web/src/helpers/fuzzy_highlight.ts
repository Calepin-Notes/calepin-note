import { fuzzyMatch } from './fuzzy'

/**
 * Pieces of a text with the characters a fuzzy query matched marked, for
 * highlighting results of the palette and the filterable menus (SPEC §8.5).
 */
export interface TextSegment {
  text: string
  matched: boolean
}

/** Splits `text` into runs of matched and unmatched characters. */
export function matchedSegments(text: string, positions: readonly number[]): TextSegment[] {
  const matched = new Set(positions)
  const chars = Array.from(text)
  return chars.reduce<TextSegment[]>((segments, char, index) => {
    const isMatch = matched.has(index)
    const last = segments.at(-1)
    if (last && last.matched === isMatch) {
      last.text += char
      return segments
    }
    segments.push({ text: char, matched: isMatch })
    return segments
  }, [])
}

/** Segments of `text` for a query (all unmatched when the query does not match). */
export function fuzzySegments(text: string, query: string): TextSegment[] {
  return matchedSegments(text, fuzzyMatch(query, text)?.positions ?? [])
}
