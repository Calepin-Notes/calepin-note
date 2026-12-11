import { test } from '@japa/runner'

test.group('SPA fallback', () => {
  test('unknown API paths answer a JSON 404', async ({ client }) => {
    const response = await client.get('/api/does-not-exist')

    response.assertStatus(404)
  })

  test('the page of a public link asks search engines not to index it', async ({
    client,
    assert,
  }) => {
    const shared = await client.get('/s/AAAAAAAAAAAAAAAAAAAAAA')
    const other = await client.get('/settings')

    assert.equal(shared.header('x-robots-tag'), 'noindex, nofollow')
    assert.isUndefined(other.header('x-robots-tag'))
  })
})
