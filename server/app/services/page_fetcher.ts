import http, { type IncomingMessage, type RequestOptions } from 'node:http'
import https from 'node:https'
import { isIP } from 'node:net'
import { inject } from '@adonisjs/core'
import { brand } from '@calepin/shared'
import HostResolver from '#services/host_resolver'
import PageFetchPolicy from '#services/page_fetch_policy'
import PageFetchSlots from '#services/page_fetch_slots'
import { rejectOnAbort } from '#helpers/abort'
import { ConnectTimeoutError, connectTimeoutShare } from '#helpers/connect_timeout'
import { decodedBytes, readableEncoding, type ReadableEncoding } from '#helpers/content_encoding'
import { ipv4First } from '#helpers/ip_address'
import { isConnectError } from '#helpers/network_errors'
import { parseFetchableUrl, redirectTarget, urlHostname, urlPort } from '#helpers/outbound_url'
import { isHtmlContentType } from '#helpers/page_title'
import type { ConnectionAttempt, FetchDeadline, FetchedPage, VettedTarget } from '#types/page_fetch'

/**
 * Nothing of the user's request is forwarded: these are the only headers
 * sent, with the `Host` of the target. No cookie, no contact detail. The
 * page is asked for uncompressed; gzip and brotli are still read, for the
 * servers that compress whatever they are asked.
 */
const requestHeaders = {
  'user-agent': `Mozilla/5.0 (compatible; ${brand.slug})`,
  'accept': 'text/html,application/xhtml+xml',
  'accept-encoding': 'identity',
} as const

/**
 * Reads an HTML page from the public internet on behalf of a user: the
 * server's only outbound HTTP call driven by user input, hence the SSRF
 * guard.
 *
 * - `http:` / `https:` only, no credentials, ports allowed by the policy;
 * - the host is resolved here and refused when ANY of its addresses is not
 *   allowed; the connection is then opened to a vetted address itself
 *   (the name is never resolved a second time: no DNS rebinding), IPv4
 *   first, the next one when the connection cannot be established, or not
 *   within its share of the time left;
 * - redirections are followed by hand, each hop vetted the same way;
 * - one deadline for the whole fetch, HTML only, a cap on the bytes read,
 *   as received and once decompressed (decompression bombs);
 * - a cap on the fetches running at once (`PageFetchSlots`): beyond it the
 *   answer is `null` at once, nothing waits.
 */
@inject()
export default class PageFetcher {
  constructor(
    private policy: PageFetchPolicy,
    private resolver: HostResolver,
    private slots: PageFetchSlots
  ) {}

  /**
   * The HTML document behind a URL, or `null` for anything else: refused
   * URL or address, unknown host, timeout, error status, other content
   * type, too many redirections, too many fetches already running. Never
   * throws and never says why, so that the caller cannot tell what the
   * server can reach.
   */
  async fetchHtml(rawUrl: string): Promise<FetchedPage | null> {
    if (!this.slots.tryAcquire()) {
      return null
    }
    // Everything below ends with the signal: the slot is held for the
    // deadline at most.
    const deadline: FetchDeadline = {
      signal: AbortSignal.timeout(this.policy.timeoutMs),
      endsAt: performance.now() + this.policy.timeoutMs,
    }
    try {
      return await this.follow(parseFetchableUrl(rawUrl), deadline)
    } catch {
      return null
    } finally {
      this.slots.release()
    }
  }

  /** Requests are sent one after the other: each depends on the previous answer. */
  private async follow(first: URL | null, deadline: FetchDeadline): Promise<FetchedPage | null> {
    let url = first
    for (let hop = 0; url && hop <= this.policy.maxRedirects; hop++) {
      const target = await this.vet(url, deadline.signal)
      if (!target) {
        return null
      }
      const response = await this.connect(target, deadline)
      const next = redirectTarget(response.statusCode ?? 0, response.headers.location, url)
      if (!next) {
        return this.readHtml(response)
      }
      response.destroy()
      url = next
    }
    return null
  }

  /** Resolves the host and keeps the target only when every address is allowed. */
  private async vet(url: URL, signal: AbortSignal): Promise<VettedTarget | null> {
    if (!this.policy.allowsPort(url.protocol, urlPort(url))) {
      return null
    }
    // The resolver cancels its queries on abort; `rejectOnAbort` makes sure
    // the fetch stops waiting even for a resolver that would not.
    const pending = this.resolver.resolve(urlHostname(url), signal)
    const addresses = await rejectOnAbort(pending, signal)
    const isAllowed = (address: string) => isIP(address) !== 0 && this.policy.allowsAddress(address)
    if (addresses.length === 0 || !addresses.every(isAllowed)) {
      return null
    }
    return { url, addresses: ipv4First(addresses) }
  }

  /**
   * Response of the first vetted address a connection can be established
   * to. One after the other, within the deadline of the fetch: a host
   * listed with an address this server has no route to (IPv6 without IPv6
   * connectivity), or one that never answers, is still read. Any other
   * failure ends the fetch.
   */
  private async connect(target: VettedTarget, deadline: FetchDeadline): Promise<IncomingMessage> {
    let failure: unknown = new Error('No address to connect to')
    // One after the other: the next address is only tried once this one failed.
    for (const [index, address] of target.addresses.entries()) {
      const connectTimeoutMs = connectTimeoutShare(
        deadline.endsAt - performance.now(),
        target.addresses.length - index
      )
      try {
        return await this.request(target.url, address, {
          signal: deadline.signal,
          connectTimeoutMs,
        })
      } catch (error) {
        if (!isConnectError(error)) {
          throw error
        }
        failure = error
      }
    }
    throw failure
  }

  /**
   * Opens a fresh connection to a vetted address (never to the host name)
   * and resolves with the response once its headers are received. Rejects
   * with a connect error when the connection is not established in time.
   */
  protected request(
    url: URL,
    address: string,
    { signal, connectTimeoutMs }: ConnectionAttempt
  ): Promise<IncomingMessage> {
    const hostname = urlHostname(url)
    const options: RequestOptions & { servername?: string } = {
      method: 'GET',
      host: address,
      family: isIP(address) === 6 ? 6 : 4,
      port: urlPort(url),
      path: `${url.pathname}${url.search}`,
      headers: { ...requestHeaders, host: url.host },
      agent: false,
      signal,
    }
    if (url.protocol === 'https:' && isIP(hostname) === 0) {
      // SNI and certificate check against the name, not the address.
      options.servername = hostname
    }
    const transport = url.protocol === 'https:' ? https : http
    return new Promise((resolve, reject) => {
      const request = transport.request(options, resolve).on('error', reject)
      const timer = setTimeout(
        () => request.destroy(new ConnectTimeoutError(connectTimeoutMs)),
        connectTimeoutMs
      )
      const stopTimer = () => clearTimeout(timer)
      // `agent: false`: the socket is always a new one, not connected yet.
      request.on('socket', (socket) => socket.once('connect', stopTimer))
      request.on('close', stopTimer)
      request.end()
    })
  }

  private async readHtml(response: IncomingMessage): Promise<FetchedPage | null> {
    const status = response.statusCode ?? 0
    const contentType = response.headers['content-type']
    const encoding = readableEncoding(response.headers['content-encoding'])
    const isHtml =
      status >= 200 && status < 300 && contentType !== undefined && isHtmlContentType(contentType)
    if (!isHtml || !encoding) {
      response.destroy()
      return null
    }
    return { body: await this.readCapped(response, encoding), contentType }
  }

  /** Reads the decoded body up to the cap, then drops the connection. */
  private async readCapped(
    response: IncomingMessage,
    encoding: ReadableEncoding
  ): Promise<Uint8Array> {
    const body = decodedBytes(response, encoding, this.policy.maxBodyBytes)
    return Buffer.concat(await Array.fromAsync(body))
  }
}
