import { mergeLines, mergeScalar, type Note } from '@calepin/shared'

/** Fields of the open note edited through the draft. */
export interface DraftFields {
  title: string
  body: string
}

/** Stored version a draft derives from. */
export interface DraftBase extends DraftFields {
  revision: number
}

export type DraftChanges = Partial<DraftFields>

/** What the draft expects to find in storage before saving over it. */
export interface DraftGuard {
  revision: number
  expected: DraftChanges
}

const draftFields = ['title', 'body'] as const

export function draftBaseOf(note: Pick<Note, 'revision' | 'title' | 'body'>): DraftBase {
  return { revision: note.revision, title: note.title, body: note.body }
}

/** The stored values a save of `changes` replaces, as the draft knows them. */
export function draftGuard(base: DraftBase, changes: DraftChanges): DraftGuard {
  const expected = Object.fromEntries(
    draftFields.filter((field) => field in changes).map((field) => [field, base[field]])
  )
  return { revision: base.revision, expected }
}

/**
 * A draft save would overwrite a version the draft never saw: the server
 * replaced the note (pull, conflict, restore: its revision changed) and a
 * saved field no longer holds what the draft started from. A write from
 * another tab keeps the revision: the draft wins, as before.
 */
export function isStaleDraft(stored: Pick<Note, 'revision' | 'title' | 'body'>, guard: DraftGuard): boolean {
  if (stored.revision === guard.revision) return false
  return draftFields.some(
    (field) => guard.expected[field] !== undefined && guard.expected[field] !== stored[field]
  )
}

function sameFields(a: DraftFields, b: DraftFields): boolean {
  return a.title === b.title && a.body === b.body
}

/**
 * The stored note only carries the draft's own content: the version it
 * started from, or that version with the save in flight applied (the
 * revision changed because a push was accepted).
 */
export function isOwnContent(stored: DraftFields, base: DraftFields, inFlight: DraftChanges | null): boolean {
  return sameFields(stored, base) || (inFlight !== null && sameFields(stored, { ...base, ...inFlight }))
}

export interface RebasedDraft extends DraftFields {
  /** Edits still to save on top of the stored version (`null`: none). */
  changes: DraftChanges | null
  /**
   * Some edits clashed with the stored version (same or adjacent lines, or
   * both titles changed): the draft as typed must be kept elsewhere (a
   * conflict copy), it is not in the result.
   */
  clashed: boolean
}

/**
 * Moves a draft onto a new stored version: the user's unsaved edits are
 * merged three-way (lines of the body, the title as a whole); where they
 * clash, the stored version wins in the result and `clashed` is set, so a
 * stale draft never overwrites it and the caller keeps a copy of it.
 */
export function rebaseDraft(base: DraftFields, draft: DraftFields, stored: DraftFields): RebasedDraft {
  const title = mergeScalar(base.title, draft.title, stored.title)
  const body = mergeLines(base.body, draft.body, stored.body)
  const merged: DraftFields = {
    title: title.clean ? title.value : stored.title,
    body: body.clean ? body.merged : stored.body,
  }
  const changed = draftFields.filter((field) => merged[field] !== stored[field])
  const changes =
    changed.length > 0 ? Object.fromEntries(changed.map((field) => [field, merged[field]])) : null
  return { ...merged, changes, clashed: !title.clean || !body.clean }
}
