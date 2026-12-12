import type SharedNote from '#models/shared_note'

/**
 * Server-side types of the share domain (the wire contracts live in
 * `@calepin/shared`).
 */

/** What a public slug resolves to: ids only (`SharedSlugResolver`). */
export interface ResolvedShare {
  shareId: string
  ownerId: string
  noteId: string
}

/** Outcome of sharing a note. */
export interface SharedNoteResult {
  share: SharedNote
  /** False when the note was already shared (the existing link is answered). */
  created: boolean
}
