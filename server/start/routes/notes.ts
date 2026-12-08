import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { throttleRevisions, throttleRevisionsIp } from '#start/limiter'

import { controllers } from '#generated/controllers'

router
  .group(() => {
    router.get(':id/revisions', [controllers.NoteRevisions, 'index']).as('revisions.index')
    router
      .get(':id/revisions/:revisionId', [controllers.NoteRevisions, 'show'])
      .as('revisions.show')
    router
      .post(':id/revisions/:revisionId/restore', [controllers.NoteRevisions, 'restore'])
      .as('revisions.restore')
  })
  .prefix('/api/notes')
  .as('notes')
  .where('id', router.matchers.uuid())
  .where('revisionId', router.matchers.uuid())
  .use([middleware.auth(), middleware.expectedUser(), throttleRevisionsIp, throttleRevisions])
