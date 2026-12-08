import type { Note, NoteRevision, NoteRevisionsResponse } from '@calepin/shared'
import { apiRequest } from '@/api/client'
import { unwrapData } from '@/api/sync'

/** History of a note (SPEC §8.4, docs/sync-protocol.md "Révisions"). */
export const notesApi = {
  /** The latest revisions, newest first. */
  async revisions(noteId: string): Promise<NoteRevision[]> {
    const body = await apiRequest<NoteRevisionsResponse>(
      'GET',
      `/api/notes/${encodeURIComponent(noteId)}/revisions`
    )
    return body.revisions
  },

  /** Rewrites the note's title and body with a revision's; returns the note. */
  async restoreRevision(noteId: string, revisionId: string): Promise<Note> {
    const path = `/api/notes/${encodeURIComponent(noteId)}/revisions/${encodeURIComponent(revisionId)}/restore`
    return unwrapData(await apiRequest<Note | { data: Note }>('POST', path))
  },
}
