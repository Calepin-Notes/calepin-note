/**
 * Addresses trusted to report the client's address in `X-Forwarded-For`
 * when `TRUSTED_PROXIES` is unset: the machine itself and the private
 * networks, where Docker places the reverse proxy (SPEC §9, issue #9).
 */
export const defaultTrustedProxies: readonly string[] = ['loopback', 'uniquelocal']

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
