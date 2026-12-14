import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { throttleAccountExport } from '#start/limiter'

import { controllers } from '#generated/controllers'

/**
 * Full account export (SPEC §8.8, §9, GDPR portability), from the apps
 * only (session cookie). A plain GET with the cookie, so a link can start
 * the download; no expected-user header: it only reads the signed-in
 * account. Each export reads the whole account: a few per hour.
 */
router
  .get('/api/export', [controllers.AccountExport, 'show'])
  .as('export.show')
  .use([middleware.auth({ guards: ['web'] }), throttleAccountExport])
