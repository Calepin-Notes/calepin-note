import { BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import BackupService from '#services/backup_service'

/** Lists the backups, here and on the off-site remote when configured. */
export default class BackupList extends BaseCommand {
  static commandName = 'backup:list'
  static description = 'List the local and off-site backups'

  static options: CommandOptions = {
    startApp: true,
  }

  async run() {
    const backups = await this.app.container.make(BackupService)
    try {
      const local = await backups.list()
      this.logger.info(`Local (${backups.directory}): ${local.length ? local.join(', ') : 'none'}`)
      if (backups.remote !== null) {
        const remote = await backups.listRemote()
        this.logger.info(
          `Off-site (${backups.remote}): ${remote.length ? remote.join(', ') : 'none'}`
        )
      }
    } catch (error) {
      this.logger.error((error as Error).message)
      this.exitCode = 1
    }
  }
}
