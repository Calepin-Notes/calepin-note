import { inject } from '@adonisjs/core'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import BackupService from '#services/backup_service'
import { nightlyJobOptions } from '#helpers/nightly_jobs'

/**
 * Nightly backup (issue #220, `start/scheduler.ts`): database and
 * attachment files, rotation, then the off-site copy when configured (which
 * also completes the copies an earlier night failed to make). Same
 * work as `node ace backup:run`. A failure is recorded in `queue_jobs` and
 * the next night tries again.
 */
@inject()
export default class BackupDatabase extends Job<Record<string, never>> {
  static options: JobOptions = { ...nightlyJobOptions, timeout: '1h' }

  constructor(private readonly backups: BackupService) {
    super()
  }

  async execute() {
    await this.backups.create()
    await this.backups.rotate()
    await this.backups.offsite()
  }
}
