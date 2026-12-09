import { fuzzyMatch } from './fuzzy'

/**
 * Pieces of a text with the characters a fuzzy query matched marked, for
 * highlighting results of the palette and the filterable menus (SPEC §8.5).
 */
export interface TextSegment {
  text: string
  matched: boolean
}

/** Characters with the combining marks following them, and the index of each. */
const characters = /\p{M}+|[^\p{M}]\p{M}*/gsu

/**
 * Splits `text` into runs of matched and unmatched characters; `positions`
 * are UTF-16 indexes of matched characters (a character keeps its marks).
 */
export function matchedSegments(text: string, positions: readonly number[]): TextSegment[] {
  const matched = new Set(positions)
  return Array.from(text.matchAll(characters)).reduce<TextSegment[]>((segments, match) => {
    const isMatch = matched.has(match.index)
    const last = segments.at(-1)
    if (last && last.matched === isMatch) {
      last.text += match[0]
      return segments
    }
    segments.push({ text: match[0], matched: isMatch })
    return segments
  }, [])
}

/** Segments of `text` for a query (all unmatched when the query does not match). */
export function fuzzySegments(text: string, query: string): TextSegment[] {
  return matchedSegments(text, fuzzyMatch(query, text)?.positions ?? [])
}
