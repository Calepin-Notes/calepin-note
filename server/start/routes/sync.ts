import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { throttleSyncIp, throttleSyncPull, throttleSyncPush } from '#start/limiter'

import { controllers } from '#generated/controllers'

/**
 * `expectedUser()` stops a tab holding another user's local data (409)
 * before any work. The push route alone accepts a large JSON body
 * (`#middleware/body_parser_middleware`).
 */
router
  .group(() => {
    router.post('push', [controllers.Sync, 'push']).as('push').use(throttleSyncPush)
    router.get('pull', [controllers.Sync, 'pull']).as('pull').use(throttleSyncPull)
  })
  .prefix('/api/sync')
  .as('sync')
  .use([middleware.auth(), middleware.expectedUser(), throttleSyncIp])
