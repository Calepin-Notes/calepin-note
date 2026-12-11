import db from '@adonisjs/lucid/services/db'
import type { ApiClient } from '@japa/api-client'
import { expectedUserHeader } from '@calepin/shared'
import type User from '#models/user'

/** `POST /api/notes/:id/share` as a signed-in client holding `user`'s data. */
export function shareAs(client: ApiClient, user: User, noteId: string) {
  return client.post(`/api/notes/${noteId}/share`).loginAs(user).header(expectedUserHeader, user.id)
}

/** `DELETE /api/notes/:id/share`. */
export function unshareAs(client: ApiClient, user: User, noteId: string) {
  return client
    .delete(`/api/notes/${noteId}/share`)
    .loginAs(user)
    .header(expectedUserHeader, user.id)
}

/** Rows of `shared_notes` of a note, oldest first, as stored. */
export function shareRows(noteId: string) {
  return db
    .from('shared_notes')
    .where('note_id', noteId)
    .orderBy('sync_seq')
    .select('id', 'user_id', 'public_slug', 'revoked_at', 'revision', 'sync_seq', 'deleted_at')
}

/** Moves a note to the trash (`at` set) or back (`null`), as a sync push would. */
export async function setNoteTrashedAt(noteId: string, at: Date | null): Promise<void> {
  await db.from('notes').where('id', noteId).update({ trashed_at: at })
}
