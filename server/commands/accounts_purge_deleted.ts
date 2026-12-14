import { BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { accountDeletionGraceDays } from '@calepin/shared'
import AccountDeletionService from '#services/account_deletion_service'

/**
 * Erases for good the accounts deleted more than the grace period ago,
 * with all their rows and attachment files (SPEC §9, §12). Meant to run
 * daily from the production scheduler (cron), e.g.
 * `30 3 * * * node ace accounts:purge-deleted` (Europe/Paris).
 */
export default class AccountsPurgeDeleted extends BaseCommand {
  static commandName = 'accounts:purge-deleted'
  static description = `Erase the accounts deleted more than ${accountDeletionGraceDays} days ago, with all their data`

  static options: CommandOptions = {
    startApp: true,
  }

  async run() {
    const service = await this.app.container.make(AccountDeletionService)
    const { purged, failed } = await service.purgeDue()
    if (failed > 0) {
      this.logger.error(`Purged ${purged} account(s); ${failed} failed and will be tried again`)
      this.exitCode = 1
      return
    }
    this.logger.success(
      `Purged ${purged} account(s) deleted more than ${accountDeletionGraceDays} days ago`
    )
  }
}
