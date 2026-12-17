import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import HealthService from '#services/health_service'

test.group('HealthService', () => {
  test('reports the test database as up', async ({ assert }) => {
    const service = await app.container.make(HealthService)

    assert.isTrue(await service.databaseIsUp())
  })
})
