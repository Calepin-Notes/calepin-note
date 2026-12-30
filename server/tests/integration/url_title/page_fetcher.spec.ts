import { test } from '@japa/runner'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { once } from 'node:events'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'
import app from '@adonisjs/core/services/app'
import { brand } from '@calepin/shared'
import HostResolver from '#services/host_resolver'
import PageFetchPolicy from '#services/page_fetch_policy'
import PageFetchSlots from '#services/page_fetch_slots'
import PageFetcher from '#services/page_fetcher'
import {
  FakeHostResolver,
  LoopbackFetchPolicy,
  startDnsServer,
  startPageServer,
  startSilentPort,
  TestDnsHostResolver,
  type SilentPort,
  type TestDnsServer,
  type TestPageServer,
} from '#tests/utils/page_fetch'
import type { ConnectionAttempt } from '#types/page_fetch'

const html = '<html><head><title>Local page</title></head></html>'

function sendHtml(response: ServerResponse, body: string = html) {
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(body)
}

function sendCompressed(response: ServerResponse, encoding: string, body: Buffer) {
  response.writeHead(200, { 'content-type': 'text/html', 'content-encoding': encoding }).end(body)
}

/** What the decompression bombs expand to. */
const bombed = Buffer.alloc(64 * 1024 * 1024)

/** Deadline too long to be what ends a read. */
class PatientLoopbackPolicy extends LoopbackFetchPolicy {
  override readonly timeoutMs: number = 5000
}

function redirect(response: ServerResponse, location: string, status: number = 302) {
  response.writeHead(status, { location }).end()
}

const text = (body: Uint8Array | undefined) => new TextDecoder().decode(body)

/** Fetcher that reaches the local test server only. */
function loopbackFetcher(
  policy: PageFetchPolicy = new LoopbackFetchPolicy(),
  slots: PageFetchSlots = new PageFetchSlots()
) {
  return new PageFetcher(policy, new FakeHostResolver({ 'page.test': ['127.0.0.1'] }), slots)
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

  test('reads a page compressed with {encoding} although asked for uncompressed')
    .with([
      { encoding: 'gzip', compressed: gzipSync(html) },
      { encoding: 'br', compressed: brotliCompressSync(html) },
    ])
    .run(async ({ assert }, { encoding, compressed }) => {
      server = await startPageServer((_request, response) => {
        sendCompressed(response, encoding, compressed)
      })

      const page = await loopbackFetcher().fetchHtml(`${server.origin}/`)

      assert.equal(text(page?.body), html)
      assert.equal(server.requests[0].headers['accept-encoding'], 'identity')
    })

  test('answers null for a body encoded with "{$self}"')
    .with(['deflate', 'zstd', 'gzip, gzip'])
    .run(async ({ assert }, encoding) => {
      server = await startPageServer((_request, response) => {
        sendCompressed(response, encoding, gzipSync(html))
      })

      assert.isNull(await loopbackFetcher().fetchHtml(`${server.origin}/`))
    })

  test('answers null for a body that is not compressed as announced', async ({ assert }) => {
    server = await startPageServer((_request, response) => {
      sendCompressed(response, 'gzip', Buffer.from(html))
    })

    assert.isNull(await loopbackFetcher().fetchHtml(`${server.origin}/`))
  })

  test('answers null when a compressed body stalls past the deadline', async ({ assert }) => {
    server = await startPageServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' })
      response.write(gzipSync(html).subarray(0, 20))
    })
    const started = Date.now()

    assert.isNull(await loopbackFetcher().fetchHtml(`${server.origin}/`))
    assert.isBelow(Date.now() - started, 2000)
  })

  test('stops a decompression bomb ({encoding}) at the size cap and drops the connection')
    .with([
      { encoding: 'gzip', bomb: gzipSync(bombed) },
      {
        encoding: 'br',
        bomb: brotliCompressSync(bombed, { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } }),
      },
    ])
    .run(async ({ assert }, { encoding, bomb }) => {
      let dropped: Promise<unknown> | undefined
      server = await startPageServer((_request, response) => {
        dropped = once(response, 'close')
        // Never ended: only the fetcher can close the connection.
        response.writeHead(200, { 'content-type': 'text/html', 'content-encoding': encoding })
        response.write(bomb)
      })
      const policy = new PatientLoopbackPolicy()

      const page = await loopbackFetcher(policy).fetchHtml(`${server.origin}/`)
      await dropped

      assert.lengthOf(page?.body ?? [], policy.maxBodyBytes)
      assert.isAbove(bombed.length / bomb.length, 500)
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
      const fetcher = new PageFetcher(new LoopbackFetchPolicy(), resolver, new PageFetchSlots())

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
    const fetcher = new PageFetcher(new LoopbackFetchPolicy(), resolver, new PageFetchSlots())

    const page = await fetcher.fetchHtml(`http://mixed.test:${server.port}/`)

    assert.isNull(page)
    assert.lengthOf(server.requests, 0)
  })

  test('resolves the host once and never again', async ({ assert }) => {
    server = await startPageServer((_request, response) => sendHtml(response))
    const resolver = new FakeHostResolver({ 'page.test': ['127.0.0.1'] })
    const fetcher = new PageFetcher(new LoopbackFetchPolicy(), resolver, new PageFetchSlots())

    await fetcher.fetchHtml(`http://page.test:${server.port}/`)

    assert.deepEqual(resolver.asked, ['page.test'])
  })

  test('answers null for a host that does not resolve', async ({ assert }) => {
    const fetcher = new PageFetcher(
      new LoopbackFetchPolicy(),
      new FakeHostResolver(),
      new PageFetchSlots()
    )

    assert.isNull(await fetcher.fetchHtml('http://unknown.test/'))
  })

  test('answers null when the resolver gives no address or not an address', async ({ assert }) => {
    const resolver = new FakeHostResolver({ 'empty.test': [], 'odd.test': ['localhost'] })
    class AnyAddressPolicy extends LoopbackFetchPolicy {
      override allowsAddress(): boolean {
        return true
      }
    }
    const fetcher = new PageFetcher(new AnyAddressPolicy(), resolver, new PageFetchSlots())

    assert.isNull(await fetcher.fetchHtml('http://empty.test/'))
    assert.isNull(await fetcher.fetchHtml('http://odd.test/'))
  })

  test('answers null when the resolver outlasts the deadline', async ({ assert }) => {
    class StuckResolver extends HostResolver {
      override resolve(): Promise<string[]> {
        return new Promise(() => {})
      }
    }
    const fetcher = new PageFetcher(
      new LoopbackFetchPolicy(),
      new StuckResolver(),
      new PageFetchSlots()
    )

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
      const fetcher = new NoConnectFetcher(new PageFetchPolicy(), resolver, new PageFetchSlots())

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

/** Policy reaching the whole loopback range and `::1`, to list several addresses. */
class AnyLoopbackPolicy extends LoopbackFetchPolicy {
  override allowsAddress(address: string): boolean {
    return address.startsWith('127.') || address === '::1'
  }
}

/** Fetcher whose connection to the listed addresses fails with the given code. */
class UnreachableAddressFetcher extends PageFetcher {
  readonly attempted: string[] = []
  unreachable: Record<string, string> = {}

  protected override request(
    url: URL,
    address: string,
    attempt: ConnectionAttempt
  ): Promise<IncomingMessage> {
    this.attempted.push(address)
    const code = this.unreachable[address]
    if (code) {
      return Promise.reject(Object.assign(new Error(code), { code }))
    }
    // Every reachable address is served by the local test server.
    return super.request(url, '127.0.0.1', attempt)
  }
}

function multiAddressFetcher(addresses: string[], unreachable: Record<string, string>) {
  const resolver = new FakeHostResolver({ 'multi.test': addresses })
  const fetcher = new UnreachableAddressFetcher(
    new AnyLoopbackPolicy(),
    resolver,
    new PageFetchSlots()
  )
  fetcher.unreachable = unreachable
  return fetcher
}

test.group('PageFetcher: several addresses', (group) => {
  let server: TestPageServer

  group.each.teardown(() => server?.close())

  test('tries IPv4 first for a host listed IPv6 first', async ({ assert }) => {
    server = await startPageServer((_request, response) => sendHtml(response))
    const fetcher = multiAddressFetcher(['::1', '127.0.0.1'], {})

    const page = await fetcher.fetchHtml(`http://multi.test:${server.port}/`)

    assert.equal(text(page?.body), html)
    assert.deepEqual(fetcher.attempted, ['127.0.0.1'])
  })

  test('tries the next vetted address when the connection fails with {$self}')
    .with(['ENETUNREACH', 'ECONNREFUSED', 'EHOSTUNREACH'])
    .run(async ({ assert }, code) => {
      server = await startPageServer((_request, response) => sendHtml(response))
      const fetcher = multiAddressFetcher(['::1', '127.0.0.2', '127.0.0.3'], {
        '127.0.0.2': code,
      })

      const page = await fetcher.fetchHtml(`http://multi.test:${server.port}/`)

      assert.equal(text(page?.body), html)
      assert.deepEqual(fetcher.attempted, ['127.0.0.2', '127.0.0.3'])
      assert.lengthOf(server.requests, 1)
    })

  test('answers null when no address can be connected to', async ({ assert }) => {
    const fetcher = multiAddressFetcher(['127.0.0.2', '::1'], {
      '127.0.0.2': 'ECONNREFUSED',
      '::1': 'ENETUNREACH',
    })

    assert.isNull(await fetcher.fetchHtml('http://multi.test/'))
    assert.deepEqual(fetcher.attempted, ['127.0.0.2', '::1'])
  })

  test('does not try another address after a failure that is not a connect error', async ({
    assert,
  }) => {
    const fetcher = multiAddressFetcher(['127.0.0.2', '127.0.0.3'], { '127.0.0.2': 'ECONNRESET' })

    assert.isNull(await fetcher.fetchHtml('http://multi.test/'))
    assert.deepEqual(fetcher.attempted, ['127.0.0.2'])
  })

  test('falls back after a connection really refused by the first address', async ({ assert }) => {
    server = await startPageServer((_request, response) => sendHtml(response))
    const resolver = new FakeHostResolver({ 'multi.test': ['127.0.0.1', '::1'] })
    class RefusedFirstFetcher extends PageFetcher {
      protected override request(url: URL, address: string, attempt: ConnectionAttempt) {
        // First address: port 1 of the loopback, where nothing listens.
        // Second one: served by the local test server.
        const target = address === '127.0.0.1' ? new URL('http://multi.test:1/') : url
        return super.request(target, '127.0.0.1', attempt)
      }
    }
    const fetcher = new RefusedFirstFetcher(new AnyLoopbackPolicy(), resolver, new PageFetchSlots())

    const page = await fetcher.fetchHtml(`http://multi.test:${server.port}/`)

    assert.equal(text(page?.body), html)
    assert.lengthOf(server.requests, 1)
  })
})

/** Deadline long enough for a share of it to be told apart from a slow machine. */
class SharedDeadlinePolicy extends AnyLoopbackPolicy {
  override readonly timeoutMs: number = 3000
}

/** Fetcher whose listed addresses are ports of the loopback, to play a mute one. */
class PortPerAddressFetcher extends PageFetcher {
  readonly attempted: string[] = []
  ports: Record<string, number> = {}

  protected override request(url: URL, address: string, attempt: ConnectionAttempt) {
    this.attempted.push(address)
    const target = new URL(url)
    target.port = String(this.ports[address])
    return super.request(target, '127.0.0.1', attempt)
  }
}

function portPerAddressFetcher(ports: Record<string, number>, policy = new SharedDeadlinePolicy()) {
  const resolver = new FakeHostResolver({ 'multi.test': Object.keys(ports) })
  const fetcher = new PortPerAddressFetcher(policy, resolver, new PageFetchSlots())
  fetcher.ports = ports
  return fetcher
}

test.group('PageFetcher: addresses that never answer', (group) => {
  let server: TestPageServer | undefined
  let silent: SilentPort | undefined

  group.each.teardown(async () => {
    await Promise.all([server?.close(), silent?.close()])
    server = undefined
    silent = undefined
  })

  test('tries the next address when one stays silent', async ({ assert }) => {
    silent = await startSilentPort()
    server = await startPageServer((_request, response) => sendHtml(response))
    const fetcher = portPerAddressFetcher({
      '127.0.0.2': silent.port,
      '127.0.0.3': silent.port,
      '127.0.0.4': server.port,
    })

    const page = await fetcher.fetchHtml('http://multi.test/')

    assert.equal(text(page?.body), html)
    assert.deepEqual(fetcher.attempted, ['127.0.0.2', '127.0.0.3', '127.0.0.4'])
  })

  test('stays within the deadline of the fetch when every address is silent', async ({
    assert,
  }) => {
    silent = await startSilentPort()
    const fetcher = portPerAddressFetcher(
      { '127.0.0.2': silent.port, '127.0.0.3': silent.port },
      new AnyLoopbackPolicy()
    )
    const started = Date.now()

    const page = await fetcher.fetchHtml('http://multi.test/')

    assert.isNull(page)
    assert.isBelow(Date.now() - started, 2000)
    assert.deepEqual(fetcher.attempted, ['127.0.0.2', '127.0.0.3'])
  })

  test('leaves a connected address the rest of the deadline to answer', async ({ assert }) => {
    // Half of the deadline is the share of the first address: the answer comes later.
    server = await startPageServer((_request, response) => {
      setTimeout(() => sendHtml(response), 1800)
    })
    const fetcher = portPerAddressFetcher({ '127.0.0.2': server.port, '127.0.0.3': server.port })

    const page = await fetcher.fetchHtml('http://multi.test/')

    assert.equal(text(page?.body), html)
    assert.deepEqual(fetcher.attempted, ['127.0.0.2'])
  })
})

test.group('PageFetcher: concurrent fetches', (group) => {
  let server: TestPageServer

  group.each.teardown(() => server?.close())

  test('answers null at once when every slot is taken', async ({ assert }) => {
    server = await startPageServer((_request, response) => sendHtml(response))
    const slots = new PageFetchSlots(2)
    const fetcher = new PageFetcher(
      new LoopbackFetchPolicy(),
      new FakeHostResolver({ 'page.test': ['127.0.0.1'] }),
      slots
    )
    const url = `${server.origin}/`

    const pages = await Promise.all([
      fetcher.fetchHtml(url),
      fetcher.fetchHtml(url),
      fetcher.fetchHtml(url),
    ])

    assert.deepEqual(
      pages.map((page) => page !== null),
      [true, true, false]
    )
    assert.lengthOf(server.requests, 2)
    assert.equal(slots.taken, 0)
  })

  test('does not resolve nor connect when saturated', async ({ assert }) => {
    const slots = new PageFetchSlots(1)
    const resolver = new FakeHostResolver({ 'page.test': ['127.0.0.1'] })
    const fetcher = new PageFetcher(new LoopbackFetchPolicy(), resolver, slots)
    slots.tryAcquire()

    const page = await fetcher.fetchHtml('http://page.test/')

    assert.isNull(page)
    assert.lengthOf(resolver.asked, 0)
    assert.equal(slots.taken, 1)
  })

  test('frees its slot after {$self}')
    .with(['a refused URL', 'an unknown host', 'a stalled page'])
    .run(async ({ assert }, failure) => {
      server = await startPageServer(() => {})
      const urls: Record<string, string> = {
        'a refused URL': 'ftp://127.0.0.1/',
        'an unknown host': 'http://unknown.test/',
        'a stalled page': `${server.origin}/`,
      }
      const slots = new PageFetchSlots(1)
      const fetcher = new PageFetcher(new LoopbackFetchPolicy(), new FakeHostResolver(), slots)

      const page = await fetcher.fetchHtml(urls[failure])

      assert.isNull(page)
      assert.equal(slots.taken, 0)
    })

  test('a name server that never answers holds a slot no longer than the deadline', async ({
    assert,
  }) => {
    const dns = await startDnsServer(null)
    server = await startPageServer((_request, response) => sendHtml(response))
    const slots = new PageFetchSlots(1)
    // Query timeout far beyond the deadline: only the abort can end the query.
    const stuck = new PageFetcher(
      new LoopbackFetchPolicy(),
      new TestDnsHostResolver(dns.port, 30_000),
      slots
    )
    const started = Date.now()

    const page = await stuck.fetchHtml('http://slow.test/')
    const next = await loopbackFetcher(undefined, slots).fetchHtml(`${server.origin}/`)
    await dns.close()

    assert.isNull(page)
    assert.isBelow(Date.now() - started, 2000)
    assert.isNotEmpty(dns.queries)
    assert.equal(text(next?.body), html)
    assert.equal(slots.taken, 0)
  })

  test('the container shares one set of four slots', async ({ assert }) => {
    const slots = await app.container.make(PageFetchSlots)
    const other = await app.container.make(PageFetchSlots)
    await app.container.make(PageFetcher)

    assert.strictEqual(other, slots)
    assert.equal(slots.capacity, 4)
    assert.equal(slots.taken, 0)
  })
})

test.group('HostResolver', (group) => {
  let dns: TestDnsServer

  group.each.teardown(() => dns?.close())

  test('answers a literal address without a query', async ({ assert }) => {
    dns = await startDnsServer({})
    const resolver = new TestDnsHostResolver(dns.port)

    assert.deepEqual(await resolver.resolve('203.0.113.7'), ['203.0.113.7'])
    assert.deepEqual(await resolver.resolve('2001:db8::1'), ['2001:db8::1'])
    assert.lengthOf(dns.queries, 0)
  })

  test('answers the IPv4 then the IPv6 addresses of a name', async ({ assert }) => {
    dns = await startDnsServer({
      'dual.test': {
        a: ['203.0.113.7', '203.0.113.8'],
        aaaa: ['2001:0db8:0000:0000:0000:0000:0000:0001'],
      },
    })

    const addresses = await new TestDnsHostResolver(dns.port).resolve('dual.test')

    assert.deepEqual(addresses, ['203.0.113.7', '203.0.113.8', '2001:db8::1'])
    assert.deepEqual([...dns.queries].sort(), ['dual.test A', 'dual.test AAAA'])
  })

  test('leaves out a family without a record', async ({ assert }) => {
    dns = await startDnsServer({
      'v4.test': { a: ['203.0.113.7'] },
      'v6.test': { aaaa: ['2001:0db8:0000:0000:0000:0000:0000:0002'] },
    })
    const resolver = new TestDnsHostResolver(dns.port)

    assert.deepEqual(await resolver.resolve('v4.test'), ['203.0.113.7'])
    assert.deepEqual(await resolver.resolve('v6.test'), ['2001:db8::2'])
  })

  test('answers no address for a name without any, known or not', async ({ assert }) => {
    dns = await startDnsServer({ 'empty.test': {} })
    const resolver = new TestDnsHostResolver(dns.port)

    assert.deepEqual(await resolver.resolve('empty.test'), [])
    assert.deepEqual(await resolver.resolve('unknown.test'), [])
  })

  test('does not read the hosts file: localhost is asked to the name server', async ({
    assert,
  }) => {
    dns = await startDnsServer({})

    const addresses = await new TestDnsHostResolver(dns.port).resolve('localhost')

    assert.deepEqual(addresses, [])
    assert.isNotEmpty(dns.queries)
  })

  test('rejects when the name server never answers, after its own timeout', async ({ assert }) => {
    dns = await startDnsServer(null)
    const started = Date.now()

    const error = await new TestDnsHostResolver(dns.port).resolve('slow.test').catch((e) => e)

    assert.equal(error.code, 'ETIMEOUT')
    assert.isBelow(Date.now() - started, 2000)
  })

  test('cancels its queries when the signal aborts', async ({ assert }) => {
    dns = await startDnsServer(null)
    const controller = new AbortController()
    const started = Date.now()

    const pending = new TestDnsHostResolver(dns.port, 30_000).resolve(
      'slow.test',
      controller.signal
    )
    setTimeout(() => controller.abort(), 50)
    const error = await pending.catch((e) => e)

    assert.equal(error.code, 'ECANCELLED')
    assert.isBelow(Date.now() - started, 2000)
    assert.isNotEmpty(dns.queries)
  })

  test('rejects without a query when the signal is already aborted', async ({ assert }) => {
    dns = await startDnsServer({ 'page.test': { a: ['203.0.113.7'] } })
    const signal = AbortSignal.abort(new Error('too late'))

    await assert.rejects(() => new TestDnsHostResolver(dns.port).resolve('page.test', signal))
    assert.lengthOf(dns.queries, 0)
  })

  test('the production resolver asks the name servers with a bounded timeout', ({ assert }) => {
    class Inspected extends HostResolver {
      bounds() {
        return { timeout: this.queryTimeoutMs, tries: this.queryTries }
      }
    }

    assert.deepEqual(new Inspected().bounds(), { timeout: 1000, tries: 2 })
  })
})
