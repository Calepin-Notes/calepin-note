const httpProtocols = ['http:', 'https:']

/**
 * Whether a string is an absolute `http:` or `https:` URL, as the WHATWG
 * parser reads it (the same parser the outbound fetch uses).
 */
export function isHttpUrl(value: string): boolean {
  return URL.canParse(value) && httpProtocols.includes(new URL(value).protocol)
}

/**
 * Parses a URL the server accepts to fetch on behalf of a user: `http:` or
 * `https:`, no credentials, a host. Answers `null` otherwise. The port and
 * the address behind the host are checked by the fetch policy.
 */
export function parseFetchableUrl(value: string): URL | null {
  if (!isHttpUrl(value)) {
    return null
  }
  const url = new URL(value)
  const hasCredentials = url.username !== '' || url.password !== ''
  return hasCredentials || url.hostname === '' ? null : url
}

/**
 * Host of a URL as the resolver and `net.isIP` expect it: an IPv6 literal
 * loses its brackets, a fully qualified name its trailing dot.
 */
export function urlHostname(url: URL): string {
  return url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '')
}

/** Port a URL connects to: the explicit one, else the default of its scheme. */
export function urlPort(url: URL): number {
  if (url.port !== '') {
    return Number(url.port)
  }
  return url.protocol === 'https:' ? 443 : 80
}

const redirectStatuses = [301, 302, 303, 307, 308]

/**
 * Target of an HTTP redirection, resolved against the URL that answered, or
 * `null` when the response is not a redirection or its target cannot be
 * fetched (other scheme, credentials, unparsable).
 */
export function redirectTarget(status: number, location: string | undefined, from: URL) {
  if (!redirectStatuses.includes(status) || !location || !URL.canParse(location, from)) {
    return null
  }
  return parseFetchableUrl(new URL(location, from).href)
}
