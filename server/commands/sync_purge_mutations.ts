import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import SyncMutationService from '#services/sync_mutation_service'
import { syncMutationRetentionDays } from '#constants/sync'

/**
 * Purges the stored push results older than the idempotence window. Meant
 * to run daily from the production scheduler (cron), see
 * docs/sync-protocol.md.
 */
export default class SyncPurgeMutations extends BaseCommand {
  static commandName = 'sync:purge-mutations'
  static description = 'Delete stored sync push results older than the idempotence window'

  static options: CommandOptions = {
    startApp: true,
  }

  @flags.number({
    description: `Age in days beyond which results are deleted (default ${syncMutationRetentionDays})`,
    default: syncMutationRetentionDays,
  })
  declare days: number

  async run() {
    if (!Number.isInteger(this.days) || this.days < 1) {
      this.logger.error('--days must be a whole number of days, 1 or more')
      this.exitCode = 1
      return
    }
    const service = await this.app.container.make(SyncMutationService)
    const deleted = await service.purgeOlderThan(this.days)
    this.logger.success(`Deleted ${deleted} stored sync result(s) older than ${this.days} days`)
  }
}
