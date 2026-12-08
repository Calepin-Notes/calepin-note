import type { NoteTag, Tag } from '@calepin/shared'
import { touch } from './entities'

export interface DuplicateTagInput {
  /** The local tag the server refused (same name as `existing`). */
  local: Tag
  /** The server tag with that name (`rejected` / `duplicate`). */
  existing: Tag
  /** Live tag links of the local database. */
  links: readonly NoteTag[]
  now: string
}

export interface DuplicateTagPlan {
  /** The local tag, soft-deleted. */
  tag: Tag
  /** Links moved to `existing`, or deleted when the note already has it. */
  links: NoteTag[]
}

/**
 * Merges a local tag into the server tag of the same name
 * (docs/sync-protocol.md "Résultats de poussée"): its links point to the
 * existing tag and the local tag is deleted. Pure, the engine stores it.
 */
export function planDuplicateTag({ local, existing, links, now }: DuplicateTagInput): DuplicateTagPlan {
  const alreadyTagged = new Set(links.filter((link) => link.tag_id === existing.id).map((link) => link.note_id))
  const moved = links
    .filter((link) => link.tag_id === local.id)
    .map((link) =>
      alreadyTagged.has(link.note_id)
        ? touch(link, { deleted_at: now }, now)
        : touch(link, { tag_id: existing.id }, now)
    )
  return { tag: touch(local, { deleted_at: now }, now), links: moved }
}
