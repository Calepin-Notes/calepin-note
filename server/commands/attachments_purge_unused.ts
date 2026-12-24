import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import AttachmentPurgeService from '#services/attachment_purge_service'
import { unusedAttachmentRetentionDays } from '#constants/attachments'

/**
 * Purges the attachments nothing references any more and the files left on
 * the disk (issue #68). Run every night by the worker
 * (`start/scheduler.ts`); the first run only dates the unused ones.
 */
export default class AttachmentsPurgeUnused extends BaseCommand {
  static commandName = 'attachments:purge-unused'
  static description = 'Delete attachments no note, revision or template references any more'

  static options: CommandOptions = {
    startApp: true,
  }

  @flags.number({
    description: `Days without any reference before deletion (default ${unusedAttachmentRetentionDays})`,
    default: unusedAttachmentRetentionDays,
  })
  declare days: number

  async run() {
    if (!Number.isInteger(this.days) || this.days < 1) {
      this.logger.error('--days must be a whole number of days, 1 or more')
      this.exitCode = 1
      return
    }
    const service = await this.app.container.make(AttachmentPurgeService)
    const { deleted, files, failed } = await service.purgeUnused(this.days)
    if (failed > 0) {
      this.logger.error(`Purge failed for ${failed} account(s), to be tried again`)
      this.exitCode = 1
      return
    }
    this.logger.success(`Deleted ${deleted} unused attachment(s) and removed ${files} file(s)`)
  }
}
