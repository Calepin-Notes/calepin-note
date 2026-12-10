import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { throttleUrlTitle, throttleUrlTitleIp } from '#start/limiter'

import { controllers } from '#generated/controllers'

/**
 * Title of the page behind a pasted URL (SPEC §8.2), from the apps only
 * (session cookie and CSRF). The server fetches the page itself: throttled
 * per account and per IP.
 */
router
  .post('/api/url-title', [controllers.UrlTitle, 'show'])
  .as('url_title.show')
  .use([middleware.auth({ guards: ['web'] }), throttleUrlTitleIp, throttleUrlTitle])
