import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { isIP, type AddressInfo } from 'node:net'
import HostResolver from '#services/host_resolver'
import PageFetchPolicy from '#services/page_fetch_policy'
import PageFetcher from '#services/page_fetcher'
import type { FetchedPage } from '#types/page_fetch'

/**
 * Policy of the fetcher tests: reaches the local test server (loopback, any
 * port) and nothing else, with a short deadline. Never bound in the
 * container: production keeps `PageFetchPolicy`.
 */
export class LoopbackFetchPolicy extends PageFetchPolicy {
  override readonly timeoutMs: number = 400

  override allowsAddress(address: string): boolean {
    return address === '127.0.0.1'
  }

  override allowsPort(_protocol: string, _port: number): boolean {
    return true
  }
}

/**
 * Resolver answering host names from a table instead of the system
 * resolver. Literal addresses answer themselves, as in production.
 */
export class FakeHostResolver extends HostResolver {
  readonly asked: string[] = []

  constructor(private hosts: Record<string, string[]> = {}) {
    super()
  }

  override async resolve(hostname: string): Promise<string[]> {
    if (isIP(hostname) !== 0) {
      return super.resolve(hostname)
    }
    this.asked.push(hostname)
    const addresses = this.hosts[hostname]
    if (!addresses) {
      throw new Error('ENOTFOUND')
    }
    return addresses
  }
}

/** Fetcher answering a fixed page (or `null`) and recording what it was asked. */
export class FakePageFetcher extends PageFetcher {
  readonly asked: string[] = []

  constructor(private page: FetchedPage | null) {
    super(new PageFetchPolicy(), new HostResolver())
  }

  override async fetchHtml(url: string): Promise<FetchedPage | null> {
    this.asked.push(url)
    return this.page
  }
}

/** An HTML page as the fetcher returns it. */
export function htmlPage(
  html: string,
  contentType: string = 'text/html; charset=utf-8'
): FetchedPage {
  return { body: new TextEncoder().encode(html), contentType }
}

/** A local HTTP server on 127.0.0.1 and the requests it received. */
export interface TestPageServer {
  origin: string
  port: number
  requests: IncomingMessage[]
  close(): Promise<void>
}

/**
 * Starts an HTTP server on a free port of 127.0.0.1 only. Close it in the
 * test's cleanup.
 */
export async function startPageServer(
  handler: (request: IncomingMessage, response: ServerResponse) => void
): Promise<TestPageServer> {
  const requests: IncomingMessage[] = []
  const server: Server = createServer((request, response) => {
    requests.push(request)
    handler(request, response)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    origin: `http://127.0.0.1:${port}`,
    port,
    requests,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections()
        server.close(() => resolve())
      }),
  }
}
