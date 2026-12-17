import db from '@adonisjs/lucid/services/db'

/**
 * Health of the running instance, read by the container healthcheck and
 * the reverse proxy (`GET /health`).
 */
export default class HealthService {
  /** Whether the database answers a trivial query. */
  async databaseIsUp(): Promise<boolean> {
    try {
      await db.rawQuery('SELECT 1')
      return true
    } catch {
      return false
    }
  }
}
