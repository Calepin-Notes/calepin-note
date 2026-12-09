import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { throttleTokenCreation, throttleTokensIp } from '#start/limiter'

import { controllers } from '#generated/controllers'

/**
 * MCP token management (SPEC §9), from the apps only (session cookie and
 * CSRF): a token can never manage tokens.
 */
router
  .group(() => {
    router.get('/', [controllers.AccessTokens, 'index']).as('index')
    router.post('/', [controllers.AccessTokens, 'store']).as('store').use(throttleTokenCreation)
    router.delete(':id', [controllers.AccessTokens, 'destroy']).as('destroy')
  })
  .prefix('/api/tokens')
  .as('tokens')
  .where('id', router.matchers.number())
  .use([middleware.auth({ guards: ['web'] }), throttleTokensIp])
