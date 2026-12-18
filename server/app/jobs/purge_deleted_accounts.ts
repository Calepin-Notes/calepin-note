import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import AccountDeletionService from '#services/account_deletion_service'
import { nightlyJobOptions } from '#helpers/nightly_jobs'

/**
 * Daily erasure of the accounts deleted more than the grace period ago,
 * with all their rows and attachment files (SPEC §9, §12,
 * `start/scheduler.ts`). Same work as `node ace accounts:purge-deleted`.
 * An account whose files could not be removed is kept for the next run,
 * and this run is recorded as failed.
 */
@inject()
export default class PurgeDeletedAccounts extends Job<Record<string, never>> {
  static options: JobOptions = nightlyJobOptions

  constructor(private readonly deletion: AccountDeletionService) {
    super()
  }

  async execute() {
    const { purged, failed } = await this.deletion.purgeDue()
    if (failed > 0) {
      throw new Error(`Purged ${purged} account(s); ${failed} failed and will be tried again`)
    }
    logger.info({ purged }, 'purged deleted accounts')
  }
}
