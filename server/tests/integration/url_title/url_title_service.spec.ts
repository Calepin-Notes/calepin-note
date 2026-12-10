import { test } from '@japa/runner'
import { maxUrlTitleLength } from '@calepin/shared'
import UrlTitleService from '#services/url_title_service'
import { FakePageFetcher, htmlPage } from '#tests/utils/page_fetch'

test.group('UrlTitleService', () => {
  test('returns the title of the fetched page', async ({ assert }) => {
    const fetcher = new FakePageFetcher(htmlPage('<title>Tom &amp; Jerry</title>'))
    const service = new UrlTitleService(fetcher)

    const title = await service.lookup('https://example.com/cartoon')

    assert.equal(title, 'Tom & Jerry')
    assert.deepEqual(fetcher.asked, ['https://example.com/cartoon'])
  })

  test('decodes the page with the charset of its content type', async ({ assert }) => {
    const page = {
      body: Buffer.from('<title>Café</title>', 'latin1'),
      contentType: 'text/html; charset=iso-8859-1',
    }
    const service = new UrlTitleService(new FakePageFetcher(page))

    assert.equal(await service.lookup('https://example.com/'), 'Café')
  })

  test('cuts a long title', async ({ assert }) => {
    const page = htmlPage(`<title>${'x'.repeat(maxUrlTitleLength * 2)}</title>`)
    const service = new UrlTitleService(new FakePageFetcher(page))

    assert.lengthOf((await service.lookup('https://example.com/')) ?? '', maxUrlTitleLength)
  })

  test('answers null when the page has no title', async ({ assert }) => {
    const service = new UrlTitleService(new FakePageFetcher(htmlPage('<h1>No title</h1>')))

    assert.isNull(await service.lookup('https://example.com/'))
  })

  test('answers null when the page could not be fetched', async ({ assert }) => {
    const service = new UrlTitleService(new FakePageFetcher(null))

    assert.isNull(await service.lookup('https://example.com/'))
  })
})
