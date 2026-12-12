import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import {
  throttlePublicShareAttachmentsIp,
  throttlePublicShareIp,
  throttleRevisions,
  throttleRevisionsIp,
} from '#start/limiter'

import { controllers } from '#generated/controllers'

/**
 * Public link of a note, for its owner: same guards as the note revision
 * routes (session only, expected user, their throttles per account and per
 * IP).
 */
router
  .group(() => {
    router.post(':id/share', [controllers.NoteShares, 'store']).as('store')
    router.delete(':id/share', [controllers.NoteShares, 'destroy']).as('destroy')
  })
  .prefix('/api/notes')
  .as('notes.share')
  .where('id', router.matchers.uuid())
  .use([middleware.auth(), middleware.expectedUser(), throttleRevisionsIp, throttleRevisions])

/**
 * What a public link serves: no account, throttled per IP. No route
 * matcher: a malformed slug or id gets the same 404 as an unknown one.
 */
router
  .group(() => {
    router.get(':slug', [controllers.PublicShares, 'show']).as('show').use(throttlePublicShareIp)
    router
      .get(':slug/attachments/:id', [controllers.PublicShares, 'attachment'])
      .as('attachment')
      .use(throttlePublicShareAttachmentsIp)
  })
  .prefix('/api/shared')
  .as('shared')
  .use(middleware.publicShareHeaders())
