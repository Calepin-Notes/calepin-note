import { isPublicAddress } from '#helpers/ip_address'

/**
 * What the server accepts to connect to and how much it reads when it
 * fetches a page on behalf of a user (SSRF guard). Stateless and resolved
 * by the container: nothing in a request can loosen it. Tests subclass it
 * to reach a local HTTP server.
 */
export default class PageFetchPolicy {
  /** Whole fetch, DNS and redirections included. */
  readonly timeoutMs: number = 5000

  /** Bytes read from a response body, received or decompressed, before the connection is dropped. */
  readonly maxBodyBytes: number = 256 * 1024

  /** Redirections followed, each one vetted like the first URL. */
  readonly maxRedirects: number = 3

  /** Only addresses of the public internet. */
  allowsAddress(address: string): boolean {
    return isPublicAddress(address)
  }

  /** Only the default port of the scheme: no scan of other services. */
  allowsPort(protocol: string, port: number): boolean {
    return (protocol === 'http:' && port === 80) || (protocol === 'https:' && port === 443)
  }
}
