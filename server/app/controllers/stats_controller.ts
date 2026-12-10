import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import StatsService from '#services/stats_service'
import { listTaskChecksValidator } from '#validators/stats'

/**
 * Activity statistics (SPEC §8.4). `GET /api/stats/task-checks` answers the
 * shared `TaskChecksResponse`, unwrapped.
 */
@inject()
export default class StatsController {
  constructor(private stats: StatsService) {}

  async taskChecks({ auth, request, serialize }: HttpContext) {
    const { since } = await request.validateUsing(listTaskChecksValidator)
    const page = await this.stats.taskChecks(auth.getUserOrFail(), since ?? null)
    return serialize.withoutWrapping(page)
  }
}
