import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import SyncMutationService from '#services/sync_mutation_service'
import { nightlyJobOptions, retentionDays } from '#helpers/nightly_jobs'

export interface PurgeSyncMutationsPayload {
  /** Age in days beyond which stored push results are deleted. */
  days: number
}

/**
 * Daily purge of the stored sync push results older than the idempotence
 * window (`start/scheduler.ts`, docs/sync-protocol.md). Same work as
 * `node ace sync:purge-mutations`.
 */
@inject()
export default class PurgeSyncMutations extends Job<PurgeSyncMutationsPayload> {
  static options: JobOptions = nightlyJobOptions

  constructor(private readonly mutations: SyncMutationService) {
    super()
  }

  async execute() {
    const days = retentionDays(this.payload.days)
    const deleted = await this.mutations.purgeOlderThan(days)
    logger.info({ deleted, days }, 'purged stored sync results')
  }
}
