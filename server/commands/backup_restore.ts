import { args, BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import BackupService from '#services/backup_service'

/**
 * Restores a backup over the current database and attachment files. Stop
 * the app and the worker first:
 *   docker compose stop app worker
 *   docker compose run --rm worker node ace backup:restore <name> --force
 *   docker compose up -d
 * The `migrate` service then applies the migrations of the running version
 * again: the whole schema is replaced, tables of later migrations included.
 */
export default class BackupRestore extends BaseCommand {
  static commandName = 'backup:restore'
  static description = 'Replace the database and the attachment files with a backup'

  static options: CommandOptions = {
    startApp: true,
  }

  @args.string({ description: 'Name of the backup (see backup:list)' })
  declare backup: string

  @flags.boolean({ description: 'Fetch the backup from the off-site remote first' })
  declare fromRemote: boolean

  @flags.boolean({ description: 'Restore without asking for confirmation' })
  declare force: boolean

  async run() {
    if (!this.force) {
      const confirmed = await this.prompt.confirm(
        `Replace every note, account and attachment with backup ${this.backup}? Stop the app and the worker first.`
      )
      if (!confirmed) {
        this.logger.info('Nothing restored')
        this.exitCode = 1
        return
      }
    }
    const backups = await this.app.container.make(BackupService)
    try {
      await backups.restore(this.backup, { fromRemote: this.fromRemote })
      this.logger.success(`Backup ${this.backup} restored. Start the app and the worker again.`)
    } catch (error) {
      this.logger.error((error as Error).message)
      this.exitCode = 1
    }
  }
}
