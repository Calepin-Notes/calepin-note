import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { DateTime } from 'luxon'
import { appRevisionAuthor } from '@calepin/shared'
import Attachment from '#models/attachment'
import OwnedRepository from '#services/owned_repository'
import EntityWriteService from '#services/entity_write_service'
import RealtimeService from '#services/realtime_service'
import AttachmentStorage from '#services/attachment_storage'
import { strayFileGraceHours } from '#constants/attachments'
import type { AttachmentPurgeOutcome, StoredFile } from '#types/attachment_purge'

/**
 * Nightly purge of the attachments nothing references any more, and of the
 * files left on the disk (issue #68, docs/sync-protocol.md "Purge des
 * pièces jointes").
 */
@inject()
export default class AttachmentPurgeService {
  constructor(
    private writer: EntityWriteService,
    private storage: AttachmentStorage,
    private realtime: RealtimeService
  ) {}

  /**
   * One account after the other, each under its write lock. Idempotent; an
   * account that fails is logged, counted and tried again on the next run.
   */
  async purgeUnused(days: number, now: DateTime = DateTime.now()): Promise<AttachmentPurgeOutcome> {
    const cutoff = now.minus({ days })
    const outcome: AttachmentPurgeOutcome = { deleted: 0, files: 0, failed: 0 }
    for (const userId of await this.ownerIds()) {
      try {
        const deleted = await this.deleteUnused(userId, cutoff, now)
        outcome.deleted += deleted
        if (deleted > 0) this.realtime.notify(userId, { type: 'changed' })
        outcome.files += await this.sweepFiles(userId, cutoff, now)
      } catch (error) {
        outcome.failed += 1
        logger.error({ userId, err: error }, 'attachment purge failed')
      }
    }
    return outcome
  }

  /** Accounts with an attachment row or a directory of files. */
  private async ownerIds(): Promise<string[]> {
    const rows: Array<{ user_id: string }> = await db.from('attachments').distinct('user_id')
    return [...new Set([...rows.map((row) => row.user_id), ...(await this.storage.userIds())])]
  }

  /**
   * Dates the live attachments that lost their last reference, clears the
   * date of those referenced again, and deletes those whose date is past
   * the cutoff (a tombstone: the other devices drop their copy).
   */
  private deleteUnused(userId: string, cutoff: DateTime, now: DateTime): Promise<number> {
    return this.writer.transaction(userId, async (trx) => {
      const repository = new OwnedRepository(Attachment, userId, trx)
      const live = await repository.query().whereNull('attachments.deleted_at')
      if (live.length === 0) return 0
      const referenced = await this.referencedIds(trx, userId)
      const unused = live.filter((attachment) => !referenced.has(attachment.id))
      const usedAgain = live.filter(
        (attachment) => referenced.has(attachment.id) && attachment.unreferencedSince
      )
      const newlyUnused = unused.filter((attachment) => !attachment.unreferencedSince)
      await this.setUnreferencedSince(repository, usedAgain, null)
      await this.setUnreferencedSince(repository, newlyUnused, now)
      const expired = unused.filter(
        ({ unreferencedSince }) => unreferencedSince && unreferencedSince <= cutoff
      )
      // One at a time: they share the transaction's connection.
      for (const attachment of expired) {
        await this.writer.update(repository, attachment, {
          attributes: { deletedAt: now },
          author: appRevisionAuthor,
        })
      }
      return expired.length
    })
  }

  /** Bookkeeping only: no new revision, nothing for the apps to pull. */
  private async setUnreferencedSince(
    repository: OwnedRepository<typeof Attachment>,
    attachments: readonly Attachment[],
    since: DateTime | null
  ): Promise<void> {
    if (attachments.length === 0) return
    await repository
      .query()
      .whereIn(
        'attachments.id',
        attachments.map((attachment) => attachment.id)
      )
      .update({ unreferenced_since: since?.toJSDate() ?? null })
  }

  /**
   * Ids written `attachment:<id>` in a note (trash included), in a revision
   * of its history (it can be restored) or in a template of the user. Any
   * mention counts, in a code block too: when in doubt, the file stays.
   */
  private async referencedIds(
    trx: TransactionClientContract,
    userId: string
  ): Promise<Set<string>> {
    const result = await trx.rawQuery<{ rows: Array<{ id: string }> }>(
      `SELECT DISTINCT lower(found.match[1]) AS id
         FROM (
           SELECT body FROM notes WHERE user_id = :userId AND deleted_at IS NULL
           UNION ALL
           SELECT note_revisions.body
             FROM note_revisions
             JOIN notes ON notes.id = note_revisions.note_id
            WHERE note_revisions.user_id = :userId AND notes.deleted_at IS NULL
           UNION ALL
           SELECT body FROM templates WHERE user_id = :userId AND deleted_at IS NULL
         ) AS texts
         CROSS JOIN LATERAL regexp_matches(texts.body, 'attachment:([0-9a-f-]{36})', 'gi')
           AS found(match)
        WHERE texts.body ILIKE '%attachment:%'`,
      { userId }
    )
    return new Set(result.rows.map((row) => row.id))
  }

  /**
   * Removes the files of the attachments deleted before the cutoff, and the
   * files no row knows (a transaction that failed after the write). Under
   * the write lock: no upload of this account is halfway meanwhile.
   */
  private async sweepFiles(userId: string, cutoff: DateTime, now: DateTime): Promise<number> {
    const files = await this.storage.list(userId)
    if (files.length === 0) return 0
    return this.writer.transaction(userId, async (trx) => {
      const rows = await new OwnedRepository(Attachment, userId, trx).query()
      const byId = new Map(rows.map((row) => [row.id, row]))
      const strayBefore = now.minus({ hours: strayFileGraceHours })
      const isUseless = (file: StoredFile) => {
        const row = file.id === null ? undefined : byId.get(file.id)
        if (!row) return file.modifiedAt.getTime() <= strayBefore.toMillis()
        return row.deletedAt !== null && row.deletedAt <= cutoff
      }
      const useless = files.filter(isUseless)
      for (const file of useless) await this.storage.removeFile(userId, file.name)
      return useless.length
    })
  }
}
