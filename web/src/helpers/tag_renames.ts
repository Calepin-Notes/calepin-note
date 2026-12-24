import { newId as defaultNewId } from './clock'
import { cleanTagName, tagKey } from './tags'

/**
 * Tag renames refused because another tag still holds the name on the
 * server (docs/sync-protocol.md "Échange de noms de tags"). Pure: the
 * engine reads the tags and queues the result.
 */
export interface PendingTagName {
  id: string
  /** Name held on the server; null for a tag it does not know, or deleted there. */
  held: string | null
  /** Local name; null when the tag is deleted here. */
  wanted: string | null
  /** The local version is still to be sent. */
  pending: boolean
}

/** The tag gives up the name it holds on the server with its next push. */
export function freesItsName(tag: PendingTagName): boolean {
  if (!tag.pending || tag.held === null) return false
  return tag.wanted === null || tagKey(tag.wanted) !== tagKey(tag.held)
}

/**
 * True when `id` waits, tag after tag, for the name it holds itself ("a"
 * and "b" swapped): no order of the renames can be accepted, one of them
 * needs an intermediate name.
 */
export function waitsForItself(id: string, tags: readonly PendingTagName[]): boolean {
  const holders = new Map(
    tags.flatMap((tag) => (tag.held === null ? [] : [[tagKey(tag.held), tag] as const]))
  )
  const seen = new Set<string>()
  let current = tags.find((tag) => tag.id === id)
  while (current && current.wanted !== null && !seen.has(current.id)) {
    seen.add(current.id)
    const holder = holders.get(tagKey(current.wanted))
    if (!holder || !freesItsName(holder)) return false
    if (holder.id === id) return true
    current = holder
  }
  return false
}

/** A free name, sent between the old and the new one: the name and a unique suffix, within the limit. */
export function intermediateTagName(wanted: string, newId: () => string = defaultNewId): string {
  return `${cleanTagName(wanted).slice(0, 50).trimEnd()} (${newId()})`
}
