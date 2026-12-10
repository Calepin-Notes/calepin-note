import { test } from '@japa/runner'
import type { ServerResponse } from 'node:http'
import app from '@adonisjs/core/services/app'
import { brand } from '@calepin/shared'
import HostResolver from '#services/host_resolver'
import PageFetchPolicy from '#services/page_fetch_policy'
import PageFetcher from '#services/page_fetcher'
import {
  FakeHostResolver,
  LoopbackFetchPolicy,
  startPageServer,
  type TestPageServer,
} from '#tests/utils/page_fetch'

const html = '<html><head><title>Local page</title></head></html>'

function sendHtml(response: ServerResponse, body: string = html) {
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(body)
}

function redirect(response: ServerResponse, location: string, status: number = 302) {
  response.writeHead(status, { location }).end()
}

const text = (body: Uint8Array | undefined) => new TextDecoder().decode(body)

/** Fetcher that reaches the local test server only. */
function loopbackFetcher(policy: PageFetchPolicy = new LoopbackFetchPolicy()) {
  return new PageFetcher(policy, new FakeHostResolver({ 'page.test': ['127.0.0.1'] }))
}

test.group('PageFetcher: reading a page', (group) => {
  let server: TestPageServer

  group.each.teardown(() => server?.close())

  test('returns the body and content type of an HTML page', async ({ assert }) => {
    server = await startPageServer((_request, response) => sendHtml(response))

    const page = await loopbackFetcher().fetchHtml(`${server.origin}/article?id=1`)

    assert.equal(text(page?.body), html)
    assert.equal(page?.contentType, 'text/html; charset=utf-8')
    assert.equal(server.requests[0].url, '/article?id=1')
  })

  test('connects to the vetted address of a host name and keeps its Host header', async ({
    assert,
  }) => {
    server = await startPageServer((_request, response) => sendHtml(response))

    const page = await loopbackFetcher().fetchHtml(`http://page.test:${server.port}/`)

    assert.equal(text(page?.body), html)
    assert.equal(server.requests[0].headers.host, `page.test:${server.port}`)
  })

  test('sends a generic user agent and nothing about the user', async ({ assert }) => {
    server = await startPageServer((_request, response) => sendHtml(response))

    await loopbackFetcher().fetchHtml(`${server.origin}/`)

    const { headers } = server.requests[0]
    assert.deepEqual(Object.keys(headers).sort(), [
      'accept',
      'accept-encoding',
      'connection',
      'host',
      'user-agent',
    ])
    assert.equal(headers['user-agent'], `Mozilla/5.0 (compatible; ${brand.slug})`)
    assert.equal(headers['accept'], 'text/html,application/xhtml+xml')
    assert.equal(headers['accept-encoding'], 'identity')
  })

  test('accepts XHTML', async ({ assert }) => {
    server = await startPageServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/xhtml+xml' }).end(html)
    })

    assert.isNotNull(await loopbackFetcher().fetchHtml(`${server.origin}/`))
  })

  test('answers null for a content type that is not HTML', async ({ assert }) => {
    server = await startPageServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' }).end('{"title":"x"}')
    })

    assert.isNull(await loopbackFetcher().fetchHtml(`${server.origin}/`))
  })

  test('answers null without a content type', async ({ assert }) => {
    server = await startPageServer((_request, response) => response.writeHead(200).end(html))

    assert.isNull(await loopbackFetcher().fetchHtml(`${server.origin}/`))
  })

  test('answers null for a compressed body', async ({ assert }) => {
    server = await startPageServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' }).end('x')
    })

    assert.isNull(await loopbackFetcher().fetchHtml(`${server.origin}/`))
  })

  test('answers null for status {$self}')
    .with([304, 401, 404, 500])
    .run(async ({ assert }, status) => {
      server = await startPageServer((_request, response) => {
        response.writeHead(status, { 'content-type': 'text/html' }).end(html)
      })

      assert.isNull(await loopbackFetcher().fetchHtml(`${server.origin}/`))
    })

  test('stops reading at the size cap', async ({ assert }) => {
    class SmallPolicy extends LoopbackFetchPolicy {
      override readonly maxBodyBytes: number = 1024
    }
    let sent = 0
    server = await startPageServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/html' })
      const chunk = 'a'.repeat(512)
      const timer = setInterval(() => {
        sent += chunk.length
        response.write(chunk)
      }, 5)
      response.on('close', () => clearInterval(timer))
    })

    const page = await loopbackFetcher(new SmallPolicy()).fetchHtml(`${server.origin}/`)

    assert.lengthOf(page?.body ?? [], 1024)
    assert.isBelow(sent, 16 * 1024)
  })

  test('answers null when the page takes longer than the deadline', async ({ assert }) => {
    server = await startPageServer(() => {})
    const started = Date.now()

    const page = await loopbackFetcher().fetchHtml(`${server.origin}/`)

    assert.isNull(page)
    assert.isBelow(Date.now() - started, 2000)
  })

  test('answers null when the body stalls past the deadline', async ({ assert }) => {
    server = await startPageServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/html' })
      response.write('<title>Never finished')
    })

    assert.isNull(await loopbackFetcher().fetchHtml(`${server.origin}/`))
  })

  test('answers null when nothing listens', async ({ assert }) => {
    server = await startPageServer((_request, response) => sendHtml(response))
    const origin = server.origin
    await server.close()

    assert.isNull(await loopbackFetcher().fetchHtml(`${origin}/`))
  })
})

test.group('PageFetcher: redirections', (group) => {
  let server: TestPageServer

  group.each.teardown(() => server?.close())

  test('follows a relative redirection', async ({ assert }) => {
    server = await startPageServer((request, response) => {
      return request.url === '/final' ? sendHtml(response) : redirect(response, '/final', 301)
    })

    const page = await loopbackFetcher().fetchHtml(`${server.origin}/start`)

    assert.equal(text(page?.body), html)
    assert.deepEqual(
      server.requests.map((request) => request.url),
      ['/start', '/final']
    )
  })

  test('follows up to three redirections', async ({ assert }) => {
    server = await startPageServer((request, response) => {
      const hop = Number(request.url?.slice(1))
      return hop === 3 ? sendHtml(response) : redirect(response, `/${hop + 1}`)
    })

    const page = await loopbackFetcher().fetchHtml(`${server.origin}/0`)

    assert.equal(text(page?.body), html)
    assert.lengthOf(server.requests, 4)
  })

  test('gives up after three redirections', async ({ assert }) => {
    server = await startPageServer((request, response) => {
      redirect(response, `/${Number(request.url?.slice(1)) + 1}`)
    })

    const page = await loopbackFetcher().fetchHtml(`${server.origin}/0`)

    assert.isNull(page)
    assert.lengthOf(server.requests, 4)
  })

  test('refuses a redirection to {$self}')
    .with([
      'http://10.0.0.1/',
      'http://169.254.169.254/latest/meta-data/',
      'http://[::1]/',
      'http://internal.test/',
      'ftp://127.0.0.1/',
      'file:///etc/passwd',
      'http://user:secret@127.0.0.1/',
    ])
    .run(async ({ assert }, location) => {
      server = await startPageServer((_request, response) => redirect(response, location))
      const resolver = new FakeHostResolver({ 'internal.test': ['192.168.1.10'] })
      const fetcher = new PageFetcher(new LoopbackFetchPolicy(), resolver)

      const page = await fetcher.fetchHtml(`${server.origin}/`)

      assert.isNull(page)
      assert.lengthOf(server.requests, 1)
    })

  test('checks the port of a redirection target', async ({ assert }) => {
    class OnePortPolicy extends LoopbackFetchPolicy {
      allowed = 0
      override allowsPort(_protocol: string, port: number): boolean {
        return port === this.allowed
      }
    }
    const other = await startPageServer((_request, response) => sendHtml(response))
    server = await startPageServer((_request, response) => redirect(response, other.origin))
    const policy = new OnePortPolicy()
    policy.allowed = server.port

    const page = await loopbackFetcher(policy).fetchHtml(`${server.origin}/`)
    await other.close()

    assert.isNull(page)
    assert.lengthOf(other.requests, 0)
  })
})

test.group('PageFetcher: address vetting', (group) => {
  let server: TestPageServer

  group.each.teardown(() => server?.close())

  test('refuses a host when any of its addresses is not allowed', async ({ assert }) => {
    server = await startPageServer((_request, response) => sendHtml(response))
    const resolver = new FakeHostResolver({ 'mixed.test': ['127.0.0.1', '10.0.0.5'] })
    const fetcher = new PageFetcher(new LoopbackFetchPolicy(), resolver)

    const page = await fetcher.fetchHtml(`http://mixed.test:${server.port}/`)

    assert.isNull(page)
    assert.lengthOf(server.requests, 0)
  })

  test('resolves the host once and never again', async ({ assert }) => {
    server = await startPageServer((_request, response) => sendHtml(response))
    const resolver = new FakeHostResolver({ 'page.test': ['127.0.0.1'] })
    const fetcher = new PageFetcher(new LoopbackFetchPolicy(), resolver)

    await fetcher.fetchHtml(`http://page.test:${server.port}/`)

    assert.deepEqual(resolver.asked, ['page.test'])
  })

  test('answers null for a host that does not resolve', async ({ assert }) => {
    const fetcher = new PageFetcher(new LoopbackFetchPolicy(), new FakeHostResolver())

    assert.isNull(await fetcher.fetchHtml('http://unknown.test/'))
  })

  test('answers null when the resolver gives no address or not an address', async ({ assert }) => {
    const resolver = new FakeHostResolver({ 'empty.test': [], 'odd.test': ['localhost'] })
    class AnyAddressPolicy extends LoopbackFetchPolicy {
      override allowsAddress(): boolean {
        return true
      }
    }
    const fetcher = new PageFetcher(new AnyAddressPolicy(), resolver)

    assert.isNull(await fetcher.fetchHtml('http://empty.test/'))
    assert.isNull(await fetcher.fetchHtml('http://odd.test/'))
  })

  test('answers null when the resolver outlasts the deadline', async ({ assert }) => {
    class StuckResolver extends HostResolver {
      override resolve(): Promise<string[]> {
        return new Promise(() => {})
      }
    }
    const fetcher = new PageFetcher(new LoopbackFetchPolicy(), new StuckResolver())

    assert.isNull(await fetcher.fetchHtml('http://slow.test/'))
  })

  test('answers null for "{$self}"')
    .with(['not a url', 'ftp://127.0.0.1/', 'http://user:pw@127.0.0.1/', ''])
    .run(async ({ assert }, url) => {
      assert.isNull(await loopbackFetcher().fetchHtml(url))
    })
})

test.group('PageFetcher: production policy', (group) => {
  let server: TestPageServer

  group.each.teardown(() => server?.close())

  test('the container builds the fetcher with the strict policy', async ({ assert }) => {
    server = await startPageServer((_request, response) => sendHtml(response))
    const fetcher = await app.container.make(PageFetcher)

    const page = await fetcher.fetchHtml(`${server.origin}/`)

    assert.isNull(page)
    assert.lengthOf(server.requests, 0)
  })

  test('refuses {$self} without connecting')
    .with([
      'http://127.0.0.1/',
      'http://localhost/',
      'http://2130706433/',
      'http://0x7f.0.0.1/',
      'http://[::1]/',
      'http://[::ffff:127.0.0.1]/',
      'http://10.0.0.1/',
      'http://192.168.1.1/',
      'http://169.254.169.254/latest/meta-data/',
      'http://100.64.0.1/',
      'http://0.0.0.0/',
      'https://[fd00::1]/',
      'http://8.8.8.8:8080/',
      'https://8.8.8.8:80/',
      'http://8.8.8.8:22/',
    ])
    .run(async ({ assert }, url) => {
      const resolver = new FakeHostResolver({ localhost: ['127.0.0.1'] })
      class NoConnectFetcher extends PageFetcher {
        connected = false
        protected override request(): never {
          this.connected = true
          throw new Error('must not connect')
        }
      }
      const fetcher = new NoConnectFetcher(new PageFetchPolicy(), resolver)

      const page = await fetcher.fetchHtml(url)

      assert.isNull(page)
      assert.isFalse(fetcher.connected)
    })

  test('allows only the default port of each scheme', ({ assert }) => {
    const policy = new PageFetchPolicy()

    assert.isTrue(policy.allowsPort('http:', 80))
    assert.isTrue(policy.allowsPort('https:', 443))
    assert.isFalse(policy.allowsPort('http:', 443))
    assert.isFalse(policy.allowsPort('https:', 80))
    assert.isFalse(policy.allowsPort('http:', 8080))
    assert.isFalse(policy.allowsPort('ftp:', 21))
  })

  test('allows only public addresses and bounds the fetch', ({ assert }) => {
    const policy = new PageFetchPolicy()

    assert.isTrue(policy.allowsAddress('8.8.8.8'))
    assert.isFalse(policy.allowsAddress('127.0.0.1'))
    assert.isFalse(policy.allowsAddress('169.254.169.254'))
    assert.equal(policy.timeoutMs, 5000)
    assert.equal(policy.maxBodyBytes, 256 * 1024)
    assert.equal(policy.maxRedirects, 3)
  })
})

test.group('HostResolver', () => {
  test('answers a literal address without a lookup', async ({ assert }) => {
    const resolver = new HostResolver()

    assert.deepEqual(await resolver.resolve('203.0.113.7'), ['203.0.113.7'])
    assert.deepEqual(await resolver.resolve('2001:db8::1'), ['2001:db8::1'])
  })

  test('resolves localhost to loopback addresses only', async ({ assert }) => {
    const addresses = await new HostResolver().resolve('localhost')

    assert.isNotEmpty(addresses)
    assert.isTrue(addresses.every((address) => address === '127.0.0.1' || address === '::1'))
  })
})
