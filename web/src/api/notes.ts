import type {
  Note,
  NoteRestoreResponse,
  NoteRevision,
  NoteRevisionResponse,
  NoteRevisionSummary,
  NoteRevisionsResponse,
} from '@calepin/shared'
import { apiRequest } from '@/api/client'
import { expectedUserHeaders } from '@/api/sync'

function revisionsPath(noteId: string): string {
  return `/api/notes/${encodeURIComponent(noteId)}/revisions`
}

/**
 * History of a note (SPEC §8.4, docs/sync-protocol.md "Révisions"), on
 * behalf of `expectedUser` (the user of the local session).
 */
export const notesApi = {
  /** The latest revisions, newest first, without their body. */
  async revisions(noteId: string, expectedUser: string): Promise<NoteRevisionSummary[]> {
    const body = await apiRequest<NoteRevisionsResponse>(
      'GET',
      revisionsPath(noteId),
      undefined,
      expectedUserHeaders(expectedUser)
    )
    return body.revisions
  },

  /** One revision with its body. */
  async revision(noteId: string, revisionId: string, expectedUser: string): Promise<NoteRevision> {
    const path = `${revisionsPath(noteId)}/${encodeURIComponent(revisionId)}`
    const body = await apiRequest<NoteRevisionResponse>('GET', path, undefined, expectedUserHeaders(expectedUser))
    return body.revision
  },

  /** Rewrites the note's title and body with a revision's; returns the note. */
  async restoreRevision(noteId: string, revisionId: string, expectedUser: string): Promise<Note> {
    const path = `${revisionsPath(noteId)}/${encodeURIComponent(revisionId)}/restore`
    const body = await apiRequest<NoteRestoreResponse>('POST', path, undefined, expectedUserHeaders(expectedUser))
    return body.note
  },
}
