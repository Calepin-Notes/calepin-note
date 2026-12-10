import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { maxUrlTitleUrlLength } from '@calepin/shared'
import PageFetcher from '#services/page_fetcher'
import { apiRateLimits } from '#start/limiter'
import { setupHttpGroup } from '#tests/utils/http'
import { exhaustLimiter, exhaustLimiterForTestClient } from '#tests/utils/sync'
import { FakePageFetcher, htmlPage } from '#tests/utils/page_fetch'
import { UserFactory } from '#database/factories/user_factory'
import type { FetchedPage } from '#types/page_fetch'

/** Replaces the outbound fetch for the running test: nothing leaves the machine. */
function fakeFetcher(page: FetchedPage | null): FakePageFetcher {
  const fetcher = new FakePageFetcher(page)
  app.container.swap(PageFetcher, () => fetcher)
  return fetcher
}

test.group('URL title', (group) => {
  setupHttpGroup(group)
  group.each.setup(() => () => app.container.restore(PageFetcher))

  test('answers the title of the page', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const fetcher = fakeFetcher(htmlPage('<html><head><title> Hello &amp; welcome </title>'))

    const response = await client
      .post('/api/url-title')
      .json({ url: '  https://example.com/article?id=1  ' })
      .loginAs(user)

    response.assertStatus(200)
    assert.deepEqual(response.body(), { title: 'Hello & welcome' })
    assert.deepEqual(fetcher.asked, ['https://example.com/article?id=1'])
  })

  test('answers a null title when the page cannot be fetched', async ({ client, assert }) => {
    const user = await UserFactory.create()
    fakeFetcher(null)

    const response = await client
      .post('/api/url-title')
      .json({ url: 'https://example.com/' })
      .loginAs(user)

    response.assertStatus(200)
    assert.deepEqual(response.body(), { title: null })
  })

  test('answers a null title when the page has none', async ({ client, assert }) => {
    const user = await UserFactory.create()
    fakeFetcher(htmlPage('<html><body>No title here</body></html>'))

    const response = await client
      .post('/api/url-title')
      .json({ url: 'https://example.com/' })
      .loginAs(user)

    response.assertStatus(200)
    assert.deepEqual(response.body(), { title: null })
  })

  test('answers a null title for a private address, without an error', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()

    const response = await client
      .post('/api/url-title')
      .json({ url: 'http://127.0.0.1/admin' })
      .loginAs(user)

    response.assertStatus(200)
    assert.deepEqual(response.body(), { title: null })
  })

  test('rejects "{$self}" as a URL')
    .with([
      'example.com',
      'ftp://example.com/file',
      'file:///etc/passwd',
      'javascript:alert(1)',
      'not a url',
      '',
    ])
    .run(async ({ client, assert }, url) => {
      const user = await UserFactory.create()
      const fetcher = fakeFetcher(htmlPage('<title>Never read</title>'))

      const response = await client.post('/api/url-title').json({ url }).loginAs(user)

      response.assertStatus(422)
      assert.lengthOf(fetcher.asked, 0)
    })

  test('words the refusal of a URL in the language of the account ({$self})')
    .with(['fr', 'en'] as const)
    .run(async ({ client }, locale) => {
      const user = await UserFactory.merge({ locale }).create()
      const messages = {
        fr: 'Saisissez une URL http ou https.',
        en: 'Enter an http or https URL.',
      }

      const response = await client
        .post('/api/url-title')
        .json({ url: 'ftp://example.com/file' })
        .loginAs(user)

      response.assertStatus(422)
      response.assertBodyContains({
        errors: [{ field: 'url', rule: 'httpUrl', message: messages[locale] }],
      } as never)
    })

  test('rejects a missing or non-string URL', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const fetcher = fakeFetcher(htmlPage('<title>Never read</title>'))

    const missing = await client
      .post('/api/url-title')
      .json({} as never)
      .loginAs(user)
    const wrongType = await client
      .post('/api/url-title')
      .json({ url: ['https://example.com/'] as never })
      .loginAs(user)

    missing.assertStatus(422)
    wrongType.assertStatus(422)
    assert.lengthOf(fetcher.asked, 0)
  })

  test('rejects a URL longer than the shared maximum', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const fetcher = fakeFetcher(htmlPage('<title>Never read</title>'))
    const prefix = 'https://example.com/'
    const url = `${prefix}${'a'.repeat(maxUrlTitleUrlLength - prefix.length + 1)}`

    const response = await client.post('/api/url-title').json({ url }).loginAs(user)

    response.assertStatus(422)
    assert.lengthOf(fetcher.asked, 0)
  })

  test('accepts a URL of exactly the shared maximum', async ({ client }) => {
    const user = await UserFactory.create()
    fakeFetcher(null)
    const prefix = 'https://example.com/'
    const url = `${prefix}${'a'.repeat(maxUrlTitleUrlLength - prefix.length)}`

    const response = await client.post('/api/url-title').json({ url }).loginAs(user)

    response.assertStatus(200)
  })

  test('requires a session', async ({ client, assert }) => {
    const fetcher = fakeFetcher(htmlPage('<title>Never read</title>'))

    const response = await client.post('/api/url-title').json({ url: 'https://example.com/' })

    response.assertStatus(401)
    assert.lengthOf(fetcher.asked, 0)
  })

  test('is rate limited per user', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const fetcher = fakeFetcher(htmlPage('<title>Never read</title>'))
    await exhaustLimiter({
      name: 'url_title',
      key: `user:${user.id}`,
      limit: apiRateLimits.urlTitlePerUser,
    })

    const response = await client
      .post('/api/url-title')
      .json({ url: 'https://example.com/' })
      .loginAs(user)

    response.assertStatus(429)
    assert.lengthOf(fetcher.asked, 0)
  })

  test('is rate limited per IP, whatever the account', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const fetcher = fakeFetcher(htmlPage('<title>Never read</title>'))
    await exhaustLimiterForTestClient({
      name: 'url_title_ip',
      limit: apiRateLimits.urlTitlePerIp,
    })

    const response = await client
      .post('/api/url-title')
      .json({ url: 'https://example.com/' })
      .loginAs(user)

    response.assertStatus(429)
    assert.lengthOf(fetcher.asked, 0)
  })
})
