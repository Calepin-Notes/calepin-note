import type { Note } from '@calepin/shared'
import { noteExcerpt } from './note_text'

/** Every note field but the body: what list filters, sorts and counts read. */
export type ListedNote = Omit<Note, 'body'>

/**
 * What the note list and the sidebar need of a note: every field but the
 * body, plus the excerpt shown under the title. Stored in the local
 * `note_summaries` table, kept in step with `notes` (see
 * `db/note_summaries.ts`), so that the live list never reads note bodies
 * (SPEC §12: a fluid list with 5,000 notes).
 */
export interface NoteSummary extends ListedNote {
  excerpt: string
}

/** The summary of a stored note. */
export function noteSummary(note: Note): NoteSummary {
  const { body, ...fields } = note
  return { ...fields, excerpt: noteExcerpt(body) }
}
