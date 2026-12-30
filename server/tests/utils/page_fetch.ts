import { createSocket, type Socket } from 'node:dgram'
import type { Resolver } from 'node:dns/promises'
import { once } from 'node:events'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { createServer as createTlsServer } from 'node:https'
import { connect, isIP, type AddressInfo, type Socket as TcpSocket } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { Worker } from 'node:worker_threads'
import HostResolver from '#services/host_resolver'
import PageFetchPolicy from '#services/page_fetch_policy'
import PageFetchSlots from '#services/page_fetch_slots'
import PageFetcher from '#services/page_fetcher'
import type { ServerCertificate } from '#tests/utils/certificates'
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
    super(new PageFetchPolicy(), new HostResolver(), new PageFetchSlots())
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

/** A local HTTP or HTTPS server on 127.0.0.1 and the requests it received. */
export interface TestPageServer {
  origin: string
  port: number
  requests: IncomingMessage[]
  close(): Promise<void>
}

/**
 * Starts an HTTP server on a free port of 127.0.0.1 only, or an HTTPS one
 * when given a certificate. Close it in the test's cleanup.
 */
export async function startPageServer(
  handler: (request: IncomingMessage, response: ServerResponse) => void,
  certificate?: ServerCertificate
): Promise<TestPageServer> {
  const requests: IncomingMessage[] = []
  const listener = (request: IncomingMessage, response: ServerResponse) => {
    requests.push(request)
    handler(request, response)
  }
  const server = certificate ? createTlsServer(certificate, listener) : createServer(listener)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    origin: `${certificate ? 'https' : 'http'}://127.0.0.1:${port}`,
    port,
    requests,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections()
        server.close(() => resolve())
      }),
  }
}

/** A port of 127.0.0.1 whose connections are never established. */
export interface SilentPort {
  port: number
  close(): Promise<void>
}

/** Listens in a worker thread, says on which port, then blocks: nothing is ever accepted. */
const silentListener = `
const { parentPort } = require('node:worker_threads')
const server = require('node:net').createServer()
server.listen({ port: 0, host: '127.0.0.1', backlog: 1 }, () => {
  parentPort.postMessage(server.address().port)
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0)
})`

/** Connections opened at most before the queue of the silent port must be full. */
const maxQueuedConnections = 16

/**
 * A port that drops connection attempts without a word, like an address
 * behind a firewall: its accept queue is filled first, and the system then
 * ignores further ones. Close it in the test's cleanup.
 */
export async function startSilentPort(): Promise<SilentPort> {
  const worker = new Worker(silentListener, { eval: true })
  const [port] = (await once(worker, 'message')) as [number]
  const sockets: TcpSocket[] = []
  const close = async () => {
    sockets.forEach((socket) => socket.destroy())
    await worker.terminate()
  }
  // One after the other, until one is left without an answer.
  while (sockets.length < maxQueuedConnections) {
    const socket = connect(port, '127.0.0.1').on('error', () => {})
    sockets.push(socket)
    const answered = await Promise.race([once(socket, 'connect'), delay(200, null)])
    if (!answered) {
      return { port, close }
    }
  }
  await close()
  throw new Error('The silent port still accepts connections')
}

/** Records of the names a test DNS server knows. */
export interface TestDnsRecords {
  /** IPv4 addresses (A records). */
  a?: string[]
  /** IPv6 addresses (AAAA records), each written as 8 full groups. */
  aaaa?: string[]
}

/** A local DNS server on 127.0.0.1 (UDP) and the queries it received. */
export interface TestDnsServer {
  port: number
  /** `<name> <A|AAAA>` of each query received, retries included. */
  queries: string[]
  close(): Promise<void>
}

const dnsTypes = { A: 1, AAAA: 28 } as const
const dnsHeaderLength = 12

/** Name asked by a DNS query and the offset where its question ends. */
function readDnsQuestion(query: Buffer): { name: string; type: number; end: number } {
  const labels: string[] = []
  let offset = dnsHeaderLength
  while (query[offset] !== 0) {
    const length = query[offset]
    labels.push(query.toString('latin1', offset + 1, offset + 1 + length))
    offset += 1 + length
  }
  return { name: labels.join('.'), type: query.readUInt16BE(offset + 1), end: offset + 5 }
}

function dnsRecordData(type: number, address: string): Buffer {
  if (type === dnsTypes.A) {
    return Buffer.from(address.split('.').map(Number))
  }
  return Buffer.from(address.split(':').flatMap((group) => [...Buffer.from(group, 'hex')]))
}

/** Answer to a query: the records, or NXDOMAIN for an unknown name. */
function dnsAnswer(query: Buffer, records: Record<string, TestDnsRecords>): Buffer {
  const { name, type, end } = readDnsQuestion(query)
  const known = records[name]
  const addresses = (type === dnsTypes.A ? known?.a : known?.aaaa) ?? []
  const header = Buffer.from(query.subarray(0, dnsHeaderLength))
  header.writeUInt16BE(known ? 0x8180 : 0x8183, 2)
  header.writeUInt16BE(addresses.length, 6)
  header.writeUInt16BE(0, 10) // no additional record (EDNS) echoed back
  const answers = addresses.map((address) => {
    const data = dnsRecordData(type, address)
    // Pointer to the question name, type, class IN, TTL 0, data length.
    const head = Buffer.from([0xc0, dnsHeaderLength, 0, type, 0, 1, 0, 0, 0, 0, 0, data.length])
    return Buffer.concat([head, data])
  })
  return Buffer.concat([header, query.subarray(dnsHeaderLength, end), ...answers])
}

/**
 * Starts a DNS server on a free UDP port of 127.0.0.1 answering A and AAAA
 * queries from `records`; `null` makes it a server that never answers.
 * Close it in the test's cleanup.
 */
export async function startDnsServer(
  records: Record<string, TestDnsRecords> | null
): Promise<TestDnsServer> {
  const socket: Socket = createSocket('udp4')
  const queries: string[] = []
  let closing: Promise<void> | undefined
  socket.on('message', (query, sender) => {
    const { name, type } = readDnsQuestion(query)
    queries.push(`${name} ${type === dnsTypes.A ? 'A' : 'AAAA'}`)
    if (records) {
      socket.send(dnsAnswer(query, records), sender.port, sender.address)
    }
  })
  await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', resolve))
  return {
    port: socket.address().port,
    queries,
    // Safe to call again: a group teardown may run after a test closed it.
    close: () => {
      closing ??= new Promise<void>((resolve) => socket.close(() => resolve()))
      return closing
    },
  }
}

/**
 * The production resolver, asking a test DNS server instead of the
 * system's name servers, with a short query timeout and a single try.
 */
export class TestDnsHostResolver extends HostResolver {
  protected override readonly queryTries: number = 1

  constructor(
    private dnsPort: number,
    protected override readonly queryTimeoutMs: number = 100
  ) {
    super()
  }

  protected override createResolver(): Resolver {
    const resolver = super.createResolver()
    resolver.setServers([`127.0.0.1:${this.dnsPort}`])
    return resolver
  }
}
