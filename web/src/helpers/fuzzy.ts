/**
 * Fuzzy matching for the command palette and the filterable menus
 * (SPEC §8.5): every character of the query must appear in order in the
 * text, case and accents ignored. Consecutive characters and characters at
 * the start of a word score higher, so "nn" ranks "New note" above "Annotations".
 */
export interface FuzzyMatch {
  score: number
  /** Indexes in the text of the matched characters, for highlighting. */
  positions: number[]
}

/** Lower case without diacritics, one output character per input one. */
export function foldText(text: string): string {
  return Array.from(text, (char) => char.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().charAt(0) || char).join('')
}

function isWordStart(text: string, index: number): boolean {
  if (index === 0) return true
  const previous = text.charAt(index - 1)
  return /[\s\-_/.:([]/.test(previous)
}

/**
 * Matches `query` against `text`. Returns `null` when some query character
 * is missing; an empty query matches everything with score 0.
 */
export function fuzzyMatch(query: string, text: string): FuzzyMatch | null {
  const needle = foldText(query.trim())
  if (needle === '') return { score: 0, positions: [] }
  const haystack = foldText(text)
  const positions: number[] = []
  let score = 0
  let from = 0
  for (const char of needle) {
    if (char === ' ') continue
    const index = haystack.indexOf(char, from)
    if (index === -1) return null
    const consecutive = positions.length > 0 && positions.at(-1) === index - 1
    score += 1 + (consecutive ? 3 : 0) + (isWordStart(haystack, index) ? 2 : 0)
    positions.push(index)
    from = index + 1
  }
  // Shorter texts win ties: "Tags" before "Tag settings".
  return { score: score - haystack.length / 1000, positions }
}

/**
 * Keeps the items whose text matches, best first; items keep their order on
 * equal scores, and an empty query returns them all unchanged.
 */
export function fuzzyFilter<T>(items: readonly T[], query: string, textOf: (item: T) => string): T[] {
  const scored = items
    .map((item, order) => ({ item, order, match: fuzzyMatch(query, textOf(item)) }))
    .filter((entry): entry is { item: T; order: number; match: FuzzyMatch } => entry.match !== null)
  scored.sort((a, b) => b.match.score - a.match.score || a.order - b.order)
  return scored.map(({ item }) => item)
}
