import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { throttleStats, throttleStatsIp } from '#start/limiter'

import { controllers } from '#generated/controllers'

/**
 * Activity statistics (SPEC §8.4), from the apps only (session cookie).
 * Each call scans a page of the note history: throttled per account and
 * per IP.
 */
router
  .get('/api/stats/task-checks', [controllers.Stats, 'taskChecks'])
  .as('stats.task_checks')
  .use([
    middleware.auth({ guards: ['web'] }),
    middleware.expectedUser(),
    throttleStatsIp,
    throttleStats,
  ])
