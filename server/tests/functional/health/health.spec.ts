import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import HealthService from '#services/health_service'

/** Stands in for a database that does not answer. */
class DownHealthService extends HealthService {
  async databaseIsUp() {
    return false
  }
}

test.group('Health', (group) => {
  group.each.setup(() => () => app.container.restore(HealthService))

  test('answers ok while the database answers', async ({ client }) => {
    const response = await client.get('/health')

    response.assertStatus(200)
    response.assertBody({ status: 'ok' })
    response.assertHeader('cache-control', 'no-store')
  })

  test('answers 503 when the database does not answer', async ({ client }) => {
    app.container.swap(HealthService, () => new DownHealthService())

    const response = await client.get('/health')

    response.assertStatus(503)
    response.assertBody({ status: 'unavailable' })
  })

  test('answers a HEAD from an uptime monitor', async ({ client }) => {
    const response = await client.head('/health')

    response.assertStatus(200)
  })

  test('does not answer a POST as a health check', async ({ client }) => {
    const response = await client.post('/health')

    response.assertStatus(404)
  })

  test('opens no session and sets no cookie', async ({ client, assert }) => {
    const response = await client.get('/health')

    assert.isUndefined(response.header('set-cookie'))
  })
})
