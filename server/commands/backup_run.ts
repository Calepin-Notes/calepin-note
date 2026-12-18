import { BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import BackupService from '#services/backup_service'

/**
 * Takes a backup now, as the nightly job does (database, attachment files,
 * rotation, off-site copy when configured). Run it before an update.
 */
export default class BackupRun extends BaseCommand {
  static commandName = 'backup:run'
  static description = 'Back up the database and the attachment files now'

  static options: CommandOptions = {
    startApp: true,
  }

  async run() {
    const backups = await this.app.container.make(BackupService)
    try {
      const name = await backups.create()
      const { removed } = await backups.rotate()
      const copied = await backups.offsite(name, removed)
      this.logger.success(`Backup ${name} created${copied ? ' and copied off-site' : ''}`)
    } catch (error) {
      this.logger.error((error as Error).message)
      this.exitCode = 1
    }
  }
}
