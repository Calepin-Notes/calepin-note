import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { throttleAccount } from '#start/limiter'

import { controllers } from '#generated/controllers'

/**
 * The signed-in user's account, from the apps only (session cookie and
 * CSRF): time zone and color theme; the rest comes in phase 13.
 */
router
  .patch('/api/account', [controllers.Account, 'update'])
  .as('account.update')
  .use([middleware.auth({ guards: ['web'] }), throttleAccount])
