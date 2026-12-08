import { entityFieldLimits, type Tag } from '@calepin/shared'
import { clampText } from './field_limits'

/**
 * Display form of a tag name: trimmed, inner spaces collapsed, within the
 * name limit.
 */
export function cleanTagName(name: string): string {
  return clampText(name.trim().replace(/\s+/g, ' '), entityFieldLimits.tagName).trimEnd()
}

/**
 * Key used to compare tag names: unique per user, case and spacing
 * insensitive. Locale-independent, like the server's `lower()`: a Turkish
 * browser must not tell "Idea" and "idea" apart.
 */
export function tagKey(name: string): string {
  return cleanTagName(name).toLowerCase()
}

export function findTagByName(tags: readonly Tag[], name: string): Tag | undefined {
  const key = tagKey(name)
  return tags.find((tag) => tag.deleted_at === null && tagKey(tag.name) === key)
}

/**
 * Tags whose name contains the query, excluding those already applied.
 */
export function suggestTags(
  tags: readonly Tag[],
  query: string,
  excludedIds: ReadonlySet<string>,
  limit = 8
): Tag[] {
  const key = tagKey(query)
  return tags
    .filter((tag) => tag.deleted_at === null && !excludedIds.has(tag.id) && tagKey(tag.name).includes(key))
    .toSorted(
      (a, b) =>
        Number(!tagKey(a.name).startsWith(key)) - Number(!tagKey(b.name).startsWith(key)) ||
        a.name.localeCompare(b.name)
    )
    .slice(0, limit)
}

/**
 * Number of notes carrying each tag, among the given notes.
 */
export function countTagUses(
  noteIds: readonly string[],
  tagIdsByNote: ReadonlyMap<string, ReadonlySet<string>>
): Map<string, number> {
  const tagIds = noteIds.flatMap((id) => [...(tagIdsByNote.get(id) ?? [])])
  return new Map([...Map.groupBy(tagIds, (id) => id)].map(([id, uses]) => [id, uses.length]))
}
