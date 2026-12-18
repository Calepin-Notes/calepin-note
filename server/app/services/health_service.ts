import db from '@adonisjs/lucid/services/db'

/**
 * Health of the running instance, read by the container healthcheck and
 * the reverse proxy (`GET /health`).
 *
 * `/health` is public and not rate limited: the answer is kept for
 * `resultTtlMs` and simultaneous calls share the query in flight, so a
 * flood of requests costs at most one query a second. Hence bound as a
 * **singleton** in `providers/health_provider.ts`.
 */
export default class HealthService {
  static readonly resultTtlMs = 1000

  #pending: Promise<boolean> | null = null
  #checkedAt = Number.NEGATIVE_INFINITY
  #lastResult = false

  /** Whether the database answers a trivial query. */
  async databaseIsUp(): Promise<boolean> {
    if (this.now() - this.#checkedAt < HealthService.resultTtlMs) {
      return this.#lastResult
    }
    this.#pending ??= this.#check()
    return this.#pending
  }

  async #check(): Promise<boolean> {
    try {
      this.#lastResult = await this.probe()
      this.#checkedAt = this.now()
      return this.#lastResult
    } finally {
      this.#pending = null
    }
  }

  /** One query to the database: `true` when it answers. */
  protected async probe(): Promise<boolean> {
    try {
      await db.rawQuery('SELECT 1')
      return true
    } catch {
      return false
    }
  }

  /** Current time in milliseconds (replaced in tests). */
  protected now(): number {
    return Date.now()
  }
}
