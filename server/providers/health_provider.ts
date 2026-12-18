import type { ApplicationService } from '@adonisjs/core/types'
import HealthService from '#services/health_service'

/**
 * Binding of the health check. The container builds a class anew for each
 * resolution unless told otherwise: the service keeps the last answer for
 * the whole process, so every `/health` request must reach the same one.
 */
export default class HealthProvider {
  constructor(protected app: ApplicationService) {}

  register() {
    this.app.container.singleton(HealthService, () => new HealthService())
  }
}
