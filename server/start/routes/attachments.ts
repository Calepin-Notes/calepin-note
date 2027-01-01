import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { throttleAttachments, throttleAttachmentsIp } from '#start/limiter'

import { controllers } from '#generated/controllers'

/**
 * Attachment files, from the apps only. Same guards as the sync routes
 * (session, expected user), throttled per account and per IP. The upload
 * body is the raw image: no body parser handles it, the service reads it
 * with the size limit of the account's plan.
 */
router
  .group(() => {
    router.put(':id', [controllers.Attachments, 'store']).as('store')
    router.get(':id', [controllers.Attachments, 'show']).as('show')
    router.delete(':id', [controllers.Attachments, 'destroy']).as('destroy')
  })
  .prefix('/api/attachments')
  .as('attachments')
  .where('id', router.matchers.uuid())
  .use([middleware.auth(), middleware.expectedUser(), throttleAttachmentsIp, throttleAttachments])
