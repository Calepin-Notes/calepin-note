import { entityFieldLimits, type Tag } from '@calepin/shared'
import { clampText } from './field_limits'
import { fuzzyFilter } from './fuzzy'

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
 * Tags named `names` (blanks dropped, duplicates merged case-insensitively):
 * existing tags are reused, the missing ones built by `create` with their
 * cleaned name. `all` lists both, in the order of `names`.
 */
export function resolveTagNames(
  tags: readonly Tag[],
  names: readonly string[],
  create: (name: string) => Tag
): { all: Tag[]; created: Tag[] } {
  const keys = names.map(tagKey)
  const unique = names.filter(
    (_name, index) => keys[index] !== '' && keys.indexOf(keys[index] ?? '') === index
  )
  const resolved = unique.map((name) => ({ existing: findTagByName(tags, name), name }))
  const created = new Map(
    resolved.filter(({ existing }) => !existing).map(({ name }) => [name, create(cleanTagName(name))])
  )
  const all = resolved
    .map(({ existing, name }) => existing ?? created.get(name))
    .filter((tag): tag is Tag => tag !== undefined)
  return { all, created: [...created.values()] }
}

/**
 * Tags matching the query by fuzzy search (SPEC §8.5: "ida" finds "idea"),
 * names starting with it first, excluding those already applied.
 */
export function suggestTags(
  tags: readonly Tag[],
  query: string,
  excludedIds: ReadonlySet<string>,
  limit = 8
): Tag[] {
  const key = tagKey(query)
  const candidates = tags.filter((tag) => tag.deleted_at === null && !excludedIds.has(tag.id))
  return fuzzyFilter(candidates, key, (tag) => tag.name)
    .toSorted((a, b) => Number(!tagKey(a.name).startsWith(key)) - Number(!tagKey(b.name).startsWith(key)))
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
