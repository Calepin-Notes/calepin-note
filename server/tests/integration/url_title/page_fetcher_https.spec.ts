import { test } from '@japa/runner'
import type { TLSSocket } from 'node:tls'
import PageFetchSlots from '#services/page_fetch_slots'
import PageFetcher from '#services/page_fetcher'
import {
  createAuthority,
  trustAuthority,
  type ServerCertificate,
  type TestAuthority,
} from '#tests/utils/certificates'
import {
  FakeHostResolver,
  LoopbackFetchPolicy,
  startPageServer,
  type TestPageServer,
} from '#tests/utils/page_fetch'

const html = '<title>Secure page</title>'

/** A deadline that leaves time for a handshake on a slow machine. */
class HttpsPolicy extends LoopbackFetchPolicy {
  override readonly timeoutMs: number = 3000
}

/** Fetcher for which every test host name is the local server. */
function httpsFetcher(addresses: string[] = ['127.0.0.1']) {
  const resolver = new FakeHostResolver({ 'page.test': addresses, 'other.test': addresses })
  return new PageFetcher(new HttpsPolicy(), resolver, new PageFetchSlots())
}

test.group('PageFetcher: HTTPS', (group) => {
  let trusted: TestAuthority
  let unknown: TestAuthority
  let distrust: () => void
  let server: TestPageServer | undefined

  group.setup(async () => {
    trusted = await createAuthority('Trusted test authority')
    unknown = await createAuthority('Unknown test authority')
    distrust = trustAuthority(trusted)
  })
  group.teardown(() => distrust())
  group.each.teardown(async () => {
    await server?.close()
    server = undefined
  })

  async function serve(certificate: ServerCertificate, delayMs: number = 0) {
    server = await startPageServer((_request, response) => {
      setTimeout(() => {
        response.writeHead(200, { 'content-type': 'text/html' }).end(html)
      }, delayMs)
    }, certificate)
    return server
  }

  test('reads a page whose certificate matches the host name', async ({ assert }) => {
    const { port, requests } = await serve(await trusted.issue('page.test'))

    const page = await httpsFetcher().fetchHtml(`https://page.test:${port}/`)

    assert.equal(Buffer.from(page?.body ?? []).toString(), html)
    assert.equal(requests[0].headers.host, `page.test:${port}`)
    assert.equal((requests[0].socket as TLSSocket).servername, 'page.test')
  })

  test('refuses a certificate made for another name', async ({ assert }) => {
    const { port, requests } = await serve(await trusted.issue('page.test'))

    assert.isNull(await httpsFetcher().fetchHtml(`https://other.test:${port}/`))
    assert.lengthOf(requests, 0)
  })

  test('refuses an address the certificate does not cover', async ({ assert }) => {
    const { port, requests } = await serve(await trusted.issue('page.test'))

    assert.isNull(await httpsFetcher().fetchHtml(`https://127.0.0.1:${port}/`))
    assert.lengthOf(requests, 0)
  })

  test('refuses a certificate of an unknown authority', async ({ assert }) => {
    const { port, requests } = await serve(await unknown.issue('page.test'))

    assert.isNull(await httpsFetcher().fetchHtml(`https://page.test:${port}/`))
    assert.lengthOf(requests, 0)
  })

  test('refuses an expired certificate', async ({ assert }) => {
    const { port, requests } = await serve(await trusted.issue('page.test', { expired: true }))

    assert.isNull(await httpsFetcher().fetchHtml(`https://page.test:${port}/`))
    assert.lengthOf(requests, 0)
  })

  test('leaves a connected server more than its share of the deadline to answer', async ({
    assert,
  }) => {
    // Two addresses: the first one has 1.5 s to connect, and answers later than that.
    const { port, requests } = await serve(await trusted.issue('page.test'), 1800)

    const page = await httpsFetcher(['127.0.0.1', '127.0.0.1']).fetchHtml(
      `https://page.test:${port}/`
    )

    assert.isNotNull(page)
    assert.lengthOf(requests, 1)
  })
})
