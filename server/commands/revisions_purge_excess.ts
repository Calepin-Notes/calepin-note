import { BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import NoteRevisionPurgeService from '#services/note_revision_purge_service'

/**
 * Trims the history of the accounts whose paid plan ended more than 30 days
 * ago (issue #502). Run every night by the worker (`start/scheduler.ts`).
 */
export default class RevisionsPurgeExcess extends BaseCommand {
  static commandName = 'revisions:purge-excess'
  static description = 'Trim the note history of the accounts back on the free plan for 30 days'

  static options: CommandOptions = {
    startApp: true,
  }

  async run() {
    const service = await this.app.container.make(NoteRevisionPurgeService)
    const { deleted, failed } = await service.purgeExcess()
    if (failed > 0) {
      this.logger.error(`Purge failed for ${failed} account(s), to be tried again`)
      this.exitCode = 1
      return
    }
    this.logger.success(`Deleted ${deleted} revision(s)`)
  }
}
