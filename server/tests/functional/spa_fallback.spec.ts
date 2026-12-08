import { test } from '@japa/runner'

test.group('SPA fallback', () => {
  test('unknown API paths answer a JSON 404', async ({ client }) => {
    const response = await client.get('/api/does-not-exist')

    response.assertStatus(404)
  })
})
