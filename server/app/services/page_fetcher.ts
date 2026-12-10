import http, { type IncomingMessage, type RequestOptions } from 'node:http'
import https from 'node:https'
import { isIP } from 'node:net'
import { inject } from '@adonisjs/core'
import { brand } from '@calepin/shared'
import HostResolver from '#services/host_resolver'
import PageFetchPolicy from '#services/page_fetch_policy'
import { rejectOnAbort } from '#helpers/abort'
import { parseFetchableUrl, redirectTarget, urlHostname, urlPort } from '#helpers/outbound_url'
import { isHtmlContentType, isIdentityEncoding } from '#helpers/page_title'
import type { FetchedPage, VettedTarget } from '#types/page_fetch'

/**
 * Nothing of the user's request is forwarded: these are the only headers
 * sent, with the `Host` of the target. No cookie, no contact detail.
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
 *   allowed; the connection is then opened to that vetted address itself
 *   (the name is never resolved a second time: no DNS rebinding);
 * - redirections are followed by hand, each hop vetted the same way;
 * - one deadline for the whole fetch, a cap on the bytes read, HTML only.
 */
@inject()
export default class PageFetcher {
  constructor(
    private policy: PageFetchPolicy,
    private resolver: HostResolver
  ) {}

  /**
   * The HTML document behind a URL, or `null` for anything else: refused
   * URL or address, unknown host, timeout, error status, other content
   * type, too many redirections. Never throws and never says why, so that
   * the caller cannot tell what the server can reach.
   */
  async fetchHtml(rawUrl: string): Promise<FetchedPage | null> {
    const signal = AbortSignal.timeout(this.policy.timeoutMs)
    try {
      return await this.follow(parseFetchableUrl(rawUrl), signal)
    } catch {
      return null
    }
  }

  /** Requests are sent one after the other: each depends on the previous answer. */
  private async follow(first: URL | null, signal: AbortSignal): Promise<FetchedPage | null> {
    let url = first
    for (let hop = 0; url && hop <= this.policy.maxRedirects; hop++) {
      const target = await this.vet(url, signal)
      if (!target) {
        return null
      }
      const response = await this.request(target, signal)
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
    const addresses = await rejectOnAbort(this.resolver.resolve(urlHostname(url)), signal)
    const isAllowed = (address: string) => isIP(address) !== 0 && this.policy.allowsAddress(address)
    if (addresses.length === 0 || !addresses.every(isAllowed)) {
      return null
    }
    return { url, address: addresses[0], family: isIP(addresses[0]) === 6 ? 6 : 4 }
  }

  /**
   * Opens a fresh connection to the vetted address (never to the host name)
   * and resolves with the response once its headers are received.
   */
  protected request(target: VettedTarget, signal: AbortSignal): Promise<IncomingMessage> {
    const { url, address, family } = target
    const hostname = urlHostname(url)
    const options: RequestOptions & { servername?: string } = {
      method: 'GET',
      host: address,
      family,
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
      transport.request(options, resolve).on('error', reject).end()
    })
  }

  private async readHtml(response: IncomingMessage): Promise<FetchedPage | null> {
    const status = response.statusCode ?? 0
    const contentType = response.headers['content-type']
    const isReadable =
      status >= 200 &&
      status < 300 &&
      contentType !== undefined &&
      isHtmlContentType(contentType) &&
      isIdentityEncoding(response.headers['content-encoding'])
    if (!isReadable) {
      response.destroy()
      return null
    }
    return { body: await this.readCapped(response), contentType }
  }

  /** Reads the body up to the cap; leaving the loop drops the connection. */
  private async readCapped(response: IncomingMessage): Promise<Uint8Array> {
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of response as AsyncIterable<Buffer>) {
      chunks.push(chunk)
      size += chunk.length
      if (size >= this.policy.maxBodyBytes) {
        break
      }
    }
    return Buffer.concat(chunks).subarray(0, this.policy.maxBodyBytes)
  }
}
