import {
  publicSharedNoteApiPath,
  type PublicSharedNote,
  type PublicSharedNoteResponse,
  type SharedNote,
  type SharedNoteResponse,
} from '@calepin/shared'
import { apiRequest } from '@/api/client'
import { expectedUserHeaders } from '@/api/sync'

function sharePath(noteId: string): string {
  return `/api/notes/${encodeURIComponent(noteId)}/share`
}

/**
 * Public links of notes (SPEC §8.8). Creating and revoking are online-only
 * requests on behalf of `expectedUser` (the user of the local session),
 * never queued; the public note is read without any session.
 */
export const sharesApi = {
  /** Creates the note's public link, or returns the one it already has. */
  async create(noteId: string, expectedUser: string): Promise<SharedNote> {
    const body = await apiRequest<SharedNoteResponse>(
      'POST',
      sharePath(noteId),
      undefined,
      expectedUserHeaders(expectedUser)
    )
    return body.share
  },

  /** Revokes the note's public link. */
  async revoke(noteId: string, expectedUser: string): Promise<void> {
    await apiRequest<null>('DELETE', sharePath(noteId), undefined, expectedUserHeaders(expectedUser))
  },

  /** The note behind a public link, as any visitor gets it. */
  async publicNote(slug: string): Promise<PublicSharedNote> {
    const body = await apiRequest<PublicSharedNoteResponse>('GET', publicSharedNoteApiPath(slug))
    return body.note
  },
}
