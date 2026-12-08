import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { throttleSync } from '#start/limiter'

import { controllers } from '#generated/controllers'

router
  .group(() => {
    router.post('push', [controllers.Sync, 'push']).as('push')
    router.get('pull', [controllers.Sync, 'pull']).as('pull')
  })
  .prefix('/api/sync')
  .as('sync')
  .use([middleware.auth(), throttleSync])
