import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import NoteRevisionPurgeService from '#services/note_revision_purge_service'
import { nightlyJobOptions } from '#helpers/nightly_jobs'

/**
 * Daily trim of the history of the accounts back on the free plan
 * (`start/scheduler.ts`, issue #502). Same work as
 * `node ace revisions:purge-excess`. The run is recorded as failed when an
 * account could not be trimmed; the next one tries again.
 */
@inject()
export default class PurgeExcessRevisions extends Job<Record<string, never>> {
  static options: JobOptions = nightlyJobOptions

  constructor(private readonly revisions: NoteRevisionPurgeService) {
    super()
  }

  async execute() {
    const { deleted, failed } = await this.revisions.purgeExcess()
    logger.info({ deleted, failed }, 'purged excess revisions')
    if (failed > 0) {
      throw new Error(`Revision purge failed for ${failed} account(s), to be tried again`)
    }
  }
}
