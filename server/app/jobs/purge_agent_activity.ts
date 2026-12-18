import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import AgentActivityService from '#services/agent_activity_service'
import { nightlyJobOptions, retentionDays } from '#helpers/nightly_jobs'

export interface PurgeAgentActivityPayload {
  /** Age in days beyond which agent activity is deleted. */
  days: number
}

/**
 * Daily purge of the agent activity older than the retention window
 * (SPEC §5, `start/scheduler.ts`). Same work as `node ace agents:purge-activity`.
 */
@inject()
export default class PurgeAgentActivity extends Job<PurgeAgentActivityPayload> {
  static options: JobOptions = nightlyJobOptions

  constructor(private readonly activity: AgentActivityService) {
    super()
  }

  async execute() {
    const days = retentionDays(this.payload.days)
    const deleted = await this.activity.purgeOlderThan(days)
    logger.info({ deleted, days }, 'purged agent activity')
  }
}
