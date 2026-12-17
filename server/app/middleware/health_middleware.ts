import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import HealthService from '#services/health_service'

/** Path read by the container healthcheck and the reverse proxy. */
export const healthPath = '/health'

/**
 * `GET /health` (SPEC §11.16): 200 while the database answers, 503
 * otherwise. Answered before routing, so neither the session (stored in the
 * database) nor any other router middleware runs: a database outage gives
 * 503, never 500, and no session or cookie is created.
 */
@inject()
export default class HealthMiddleware {
  constructor(private health: HealthService) {}

  async handle({ request, response }: HttpContext, next: NextFn) {
    if (request.method() !== 'GET' || request.url() !== healthPath) {
      return next()
    }
    response.header('Cache-Control', 'no-store')
    if (await this.health.databaseIsUp()) {
      return response.ok({ status: 'ok' })
    }
    return response.serviceUnavailable({ status: 'unavailable' })
  }
}
