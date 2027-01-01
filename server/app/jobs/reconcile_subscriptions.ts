import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import SubscriptionService from '#billing/subscription_service'
import { nightlyJobOptions } from '#helpers/nightly_jobs'

/**
 * Nightly check of the paid plans against the payment provider
 * (`start/scheduler.ts`, issue #503). Does nothing on a server that sells
 * nothing. The run is recorded as failed when an account could not be
 * checked; the next one tries again.
 */
@inject()
export default class ReconcileSubscriptions extends Job<Record<string, never>> {
  static options: JobOptions = { ...nightlyJobOptions, timeout: '1h' }

  constructor(private readonly subscriptions: SubscriptionService) {
    super()
  }

  async execute() {
    const { checked, failed } = await this.subscriptions.reconcile()
    logger.info({ checked, failed }, 'checked subscriptions')
    if (failed > 0) {
      throw new Error(`Subscription check failed for ${failed} account(s), to be tried again`)
    }
  }
}
