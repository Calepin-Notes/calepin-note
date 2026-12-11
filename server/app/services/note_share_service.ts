import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { appRevisionAuthor } from '@calepin/shared'
import type User from '#models/user'
import Note from '#models/note'
import SharedNote from '#models/shared_note'
import OwnedRepository from '#services/owned_repository'
import EntityWriteService from '#services/entity_write_service'
import RealtimeService from '#services/realtime_service'
import { generatePublicSlug } from '#helpers/public_slug'
import { NoteNotFoundError } from '#exceptions/note_errors'
import type { SharedNoteResult } from '#types/shares'

/**
 * Public links of the user's notes (SPEC §5 `shared_notes`, §8.8): the
 * owner's side. Rows are written like any synced row (same lock, revision
 * and `sync_seq`), so the other devices learn about a link through the pull.
 */
@inject()
export default class NoteShareService {
  constructor(
    private writer: EntityWriteService,
    private realtime: RealtimeService
  ) {}

  /**
   * Shares a note: creates its public link, or answers the live one when
   * the note is already shared (idempotent). After a revocation, a new row
   * with a new slug is created: an old link never works again.
   *
   * @throws NoteNotFoundError when the note is missing, of another user,
   * deleted or in the trash
   */
  async share(user: User, noteId: string, origin?: string): Promise<SharedNoteResult> {
    const result = await this.writer.transaction(user.id, async (trx) => {
      await this.assertLiveNote(user.id, noteId, trx)
      const repository = new OwnedRepository(SharedNote, user.id, trx)
      const existing = await this.liveShare(repository, noteId)
      if (existing) return { share: existing, created: false }
      const share = await this.writer.create(repository, {
        attributes: { id: uuidv7(), noteId, publicSlug: generatePublicSlug(), revokedAt: null },
        author: appRevisionAuthor,
      })
      return { share, created: true }
    })
    if (result.created) this.notifyChanged(user.id, origin)
    return result
  }

  /**
   * Stops sharing a note: its live link gets `revoked_at`, a new revision
   * and a new `sync_seq`. Nothing to revoke is not an error.
   *
   * @returns whether a link was revoked
   * A note in the trash can still be unshared: its link is dormant, and
   * would work again once the note is restored.
   *
   * @throws NoteNotFoundError when the note is missing, of another user or
   * deleted
   */
  async revoke(user: User, noteId: string, origin?: string): Promise<boolean> {
    const revoked = await this.writer.transaction(user.id, async (trx) => {
      await this.assertLiveNote(user.id, noteId, trx, { allowTrashed: true })
      const repository = new OwnedRepository(SharedNote, user.id, trx)
      const share = await this.liveShare(repository, noteId)
      if (!share) return false
      await this.writer.update(repository, share, {
        attributes: { revokedAt: DateTime.now() },
        author: appRevisionAuthor,
      })
      return true
    })
    if (revoked) this.notifyChanged(user.id, origin)
    return revoked
  }

  private liveShare(
    repository: OwnedRepository<typeof SharedNote>,
    noteId: string
  ): Promise<SharedNote | null> {
    return repository
      .query()
      .where('shared_notes.note_id', noteId)
      .whereNull('shared_notes.revoked_at')
      .whereNull('shared_notes.deleted_at')
      .first()
  }

  private async assertLiveNote(
    ownerId: string,
    noteId: string,
    trx: TransactionClientContract,
    options: { allowTrashed?: boolean } = {}
  ): Promise<void> {
    const note = await new OwnedRepository(Note, ownerId, trx).find(noteId)
    if (!note || note.deletedAt) throw new NoteNotFoundError()
    if (note.trashedAt && !options.allowTrashed) throw new NoteNotFoundError()
  }

  private notifyChanged(userId: string, origin?: string): void {
    this.realtime.notify(userId, origin ? { type: 'changed', origin } : { type: 'changed' })
  }
}
