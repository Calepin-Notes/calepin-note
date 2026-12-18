import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import HealthService from '#services/health_service'

/** Counts the database probes and runs on a clock the test moves. */
class CountingHealthService extends HealthService {
  probes = 0
  clock = 0
  answer = true

  protected async probe() {
    this.probes += 1
    return this.answer
  }

  protected now() {
    return this.clock
  }
}

test.group('HealthService', () => {
  test('reports the test database as up', async ({ assert }) => {
    const service = new HealthService()

    assert.isTrue(await service.databaseIsUp())
  })

  test('reports the database as down when its query fails', async ({ assert, cleanup }) => {
    const rawQuery = db.rawQuery
    cleanup(() => {
      db.rawQuery = rawQuery
    })
    db.rawQuery = () => {
      throw new Error('connection refused')
    }
    const service = new HealthService()

    assert.isFalse(await service.databaseIsUp())
  })

  test('answers calls close together with one probe', async ({ assert }) => {
    const service = new CountingHealthService()

    await service.databaseIsUp()
    service.clock = HealthService.resultTtlMs - 1
    const up = await service.databaseIsUp()

    assert.isTrue(up)
    assert.equal(service.probes, 1)
  })

  test('shares the probe in flight between simultaneous calls', async ({ assert }) => {
    const service = new CountingHealthService()

    const answers = await Promise.all([service.databaseIsUp(), service.databaseIsUp()])

    assert.deepEqual(answers, [true, true])
    assert.equal(service.probes, 1)
  })

  test('probes again once the answer is a second old', async ({ assert }) => {
    const service = new CountingHealthService()
    await service.databaseIsUp()

    service.clock = HealthService.resultTtlMs
    service.answer = false
    const up = await service.databaseIsUp()

    assert.isFalse(up)
    assert.equal(service.probes, 2)
  })

  test('is one instance for the whole process', async ({ assert }) => {
    const first = await app.container.make(HealthService)
    const second = await app.container.make(HealthService)

    assert.strictEqual(first, second)
  })
})
