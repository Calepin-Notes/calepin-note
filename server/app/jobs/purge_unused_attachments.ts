import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import AttachmentPurgeService from '#services/attachment_purge_service'
import { nightlyJobOptions, retentionDays } from '#helpers/nightly_jobs'

export interface PurgeUnusedAttachmentsPayload {
  /** Days without any reference before an attachment is deleted. */
  days: number
}

/**
 * Daily purge of the attachments nothing references any more and of the
 * files left on the disk (`start/scheduler.ts`, issue #68). Same work as
 * `node ace attachments:purge-unused`. The run is recorded as failed when
 * an account could not be purged; the next one tries again.
 */
@inject()
export default class PurgeUnusedAttachments extends Job<PurgeUnusedAttachmentsPayload> {
  static options: JobOptions = nightlyJobOptions

  constructor(private readonly attachments: AttachmentPurgeService) {
    super()
  }

  async execute() {
    const days = retentionDays(this.payload.days)
    const { deleted, files, failed } = await this.attachments.purgeUnused(days)
    logger.info({ deleted, files, failed, days }, 'purged unused attachments')
    if (failed > 0) {
      throw new Error(`Attachment purge failed for ${failed} account(s), to be tried again`)
    }
  }
}
