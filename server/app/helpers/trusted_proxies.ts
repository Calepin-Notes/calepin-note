/**
 * Addresses trusted to report the client's address in `X-Forwarded-For`
 * when `TRUSTED_PROXIES` is unset: the machine itself, as AdonisJS does by
 * default. In production the compose file sets the range of its Docker
 * network, where Caddy runs (SPEC §9, issue #9).
 */
export const defaultTrustedProxies: readonly string[] = ['loopback']

/**
 * The proxies the HTTP server trusts, from the comma-separated
 * `TRUSTED_PROXIES` variable: addresses, CIDR ranges or the `proxy-addr`
 * names (`loopback`, `linklocal`, `uniquelocal`).
 */
export function parseTrustedProxies(raw: string | undefined): string[] {
  const entries = (raw ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '')
  return entries.length > 0 ? entries : [...defaultTrustedProxies]
}
