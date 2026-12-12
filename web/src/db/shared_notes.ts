import type { SharedNote } from '@calepin/shared'
import { activeSharesByNote, revokedShare } from '@/helpers/shared_notes'
import type { LocalDatabase } from './database'

/**
 * Public links of notes on the device (SPEC §8.8). The server is their only
 * author: rows come from the pull, or from the answer of the request that
 * created or revoked one, stored at once so the screen does not wait for the
 * pull. Never in the outbox, never merged.
 */

/** Stores a link as the server answered it. */
export async function storeSharedNote(db: LocalDatabase, share: SharedNote): Promise<void> {
  await db.shared_notes.put(share)
}

/**
 * Marks the active link of a note as revoked (the server answers a
 * revocation without a body); the pull then brings the server's row.
 * Resolves to the revoked row, or null when the note had no active link.
 */
export function revokeStoredShare(
  db: LocalDatabase,
  noteId: string,
  now: string
): Promise<SharedNote | null> {
  return db.transaction('rw', db.shared_notes, async () => {
    const rows = await db.shared_notes.where('note_id').equals(noteId).toArray()
    const active = activeSharesByNote(rows).get(noteId)
    if (!active) return null
    const revoked = revokedShare(active, now)
    await db.shared_notes.put(revoked)
    return revoked
  })
}
