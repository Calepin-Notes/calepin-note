import db from '@adonisjs/lucid/services/db'
import { isPublicSlug } from '@calepin/shared'
import type { ResolvedShare } from '#types/shares'

/**
 * The one read of the share feature that is not owner-scoped, and why: a
 * visitor holds a slug, not an account, so the owner is what the lookup has
 * to find out. It is kept as narrow as `OwnedRepository.idTaken`:
 *
 * - it runs on the query builder, on the unique `public_slug` index, and
 *   selects three ids, never a row or any content;
 * - only a live link of a live account resolves (not revoked, not deleted,
 *   `users.deleted_at` null);
 * - everything else (note, attachments) is then read by the caller through
 *   `OwnedRepository` with the resolved owner id, like any other read.
 *
 * Do not add columns to the selection and do not call it outside
 * `PublicShareService`.
 */
export default class SharedSlugResolver {
  /**
   * Owner, note and row of the live link behind a slug; `null` when the
   * slug is malformed, unknown, revoked or of a deleted account.
   */
  async resolve(slug: unknown): Promise<ResolvedShare | null> {
    if (!isPublicSlug(slug)) return null
    const row = await db
      .from('shared_notes')
      .join('users', 'users.id', 'shared_notes.user_id')
      .where('shared_notes.public_slug', slug)
      .whereNull('shared_notes.revoked_at')
      .whereNull('shared_notes.deleted_at')
      .whereNull('users.deleted_at')
      .select(
        'shared_notes.id as share_id',
        'shared_notes.user_id as owner_id',
        'shared_notes.note_id as note_id'
      )
      .first()
    return row ? { shareId: row.share_id, ownerId: row.owner_id, noteId: row.note_id } : null
  }
}
