import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { freePlan } from '@calepin/shared'
import NoteRevision from '#models/note_revision'
import User from '#models/user'
import EntityWriteService from '#services/entity_write_service'
import OwnedRepository from '#services/owned_repository'
import PlanService from '#services/plan_service'

export interface RevisionPurgeOutcome {
  /** Revisions deleted. */
  deleted: number
  /** Accounts that failed, tried again on the next run. */
  failed: number
}

/**
 * Trims the history of the accounts whose paid plan ended more than
 * `historyGraceDays` ago to what the free plan keeps (SPEC §9). Writing a
 * note already trims that note: this takes care of those left untouched.
 */
@inject()
export default class NoteRevisionPurgeService {
  constructor(
    private writer: EntityWriteService,
    private plans: PlanService
  ) {}

  /** One account after the other, each under its write lock. Idempotent. */
  async purgeExcess(): Promise<RevisionPurgeOutcome> {
    const outcome: RevisionPurgeOutcome = { deleted: 0, failed: 0 }
    const ended = await User.query()
      .select('id')
      .whereNot('plan', freePlan)
      .where('plan_expires_at', '<=', this.plans.historyCutoff().toJSDate())
    for (const { id } of ended) {
      try {
        outcome.deleted += await this.trim(id)
      } catch (error) {
        outcome.failed += 1
        logger.error({ userId: id, err: error }, 'revision purge failed')
      }
    }
    return outcome
  }

  private trim(userId: string): Promise<number> {
    return this.writer.transaction(userId, async (trx) => {
      // Read again, and locked: the account may just have renewed its plan.
      const user = await User.query({ client: trx }).where('id', userId).forShare().firstOrFail()
      const revisions = new OwnedRepository(NoteRevision, userId, trx)
      const ranked = revisions
        .query()
        .clearSelect()
        .select('note_revisions.id')
        .select(
          trx.raw(
            'row_number() OVER (PARTITION BY note_revisions.note_id ORDER BY note_revisions.revision DESC, note_revisions.created_at DESC) AS position'
          )
        )
      const excess = trx
        .from(ranked.as('ranked'))
        .select('ranked.id')
        .where('ranked.position', '>', this.plans.maxNoteRevisions(user))
      const deleted = await revisions.query().whereIn('note_revisions.id', excess).delete()
      return Number(deleted[0] ?? 0)
    })
  }
}
