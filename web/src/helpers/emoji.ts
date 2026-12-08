/**
 * Emoji suggestions after « : » and two characters (SPEC §8.2), from a list
 * of short names and tags (passed in so the list loads lazily).
 */
export interface EmojiEntry {
  emoji: string
  names: string[]
  tags: string[]
}

export interface EmojiMatch {
  emoji: string
  name: string
}

/** Shortest name first among names starting with the query, then tag and name substrings. */
function emojiRank(entry: EmojiEntry, query: string): number | null {
  if (entry.names.some((name) => name.startsWith(query))) return 0
  if (entry.tags.some((tag) => tag.startsWith(query))) return 1
  return entry.names.some((name) => name.includes(query)) ? 2 : null
}

export function searchEmoji(entries: readonly EmojiEntry[], rawQuery: string, limit = 30): EmojiMatch[] {
  const query = rawQuery.toLowerCase()
  if (query.length < 2) return []
  return entries
    .flatMap((entry) => {
      const rank = emojiRank(entry, query)
      const name = entry.names.find((candidate) => candidate.startsWith(query)) ?? entry.names[0]
      return rank === null || !name ? [] : [{ rank, match: { emoji: entry.emoji, name } }]
    })
    .sort((a, b) => a.rank - b.rank || a.match.name.length - b.match.name.length)
    .slice(0, limit)
    .map(({ match }) => match)
}
