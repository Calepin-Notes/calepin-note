/**
 * Content-Security-Policy of the web app (SPEC §9, issues #120, #133): one
 * definition for every place the SPA document is served from (AdonisJS
 * routes through Shield, its static `index.html`, `vite preview` in the
 * end-to-end tests), so they cannot drift apart.
 *
 * The barrier against an injected script is `script-src 'self'`: no inline
 * or third-party script runs. `connect-src` is a closed list rather than any
 * `https:` host, which narrows where a script could send data with `fetch`
 * (images may still load from anywhere, so it is no full guard against
 * leaks). The price: an AI provider at an address of the user's own (the
 * `custom` provider) must be added by the operator in `CSP_CONNECT_EXTRA`.
 */
import { anthropicBaseUrl, openAiCompatibleBaseUrls } from './assistant_providers.js'
import { githubRawOrigin } from './helpers/github_permalink.js'

/** Directive name → its sources, in the order they are written. */
export type CspDirectives = Record<string, string[]>

/** Assistant models served on the device (Ollama, LM Studio, a local proxy). */
const localOrigins = ['http://localhost:*', 'http://127.0.0.1:*']

/**
 * Distinct origins of the remote AI providers offered by name. Local ones
 * are covered by `localOrigins`, whatever their port.
 */
export function assistantProviderOrigins(): string[] {
  const urls = [anthropicBaseUrl, ...Object.values(openAiCompatibleBaseUrls)]
  const remote = urls.filter((url) => url.startsWith('https://'))
  return [...new Set(remote.map(urlOrigin))]
}

/** `scheme://host[:port]` of an absolute URL. */
function urlOrigin(url: string): string {
  return url.match(/^[a-z]+:\/\/[^/?#]+/)?.[0] ?? url
}

/**
 * An `http(s)` origin alone: no path, query, credentials nor trailing slash.
 * The host is a name, an IPv4 address or a bracketed IPv6 address.
 */
const originPattern = /^https?:\/\/(?:[a-z0-9.-]+|\[[0-9a-f:.]+\])(?::\d{1,5})?$/i

/**
 * The origins of a comma-separated setting (`CSP_CONNECT_EXTRA`). An entry
 * that is not an `http(s)` origin, with no path, throws: a typo must not
 * silently leave the assistant blocked, nor open a wider source than meant.
 */
export function parseCspOrigins(raw: string | undefined): string[] {
  const entries = (raw ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry !== '')
  return entries.map(cspOrigin)
}

function cspOrigin(entry: string): string {
  if (!originPattern.test(entry)) {
    throw new Error(`Not an http(s) origin: ${entry}`)
  }
  return entry.toLowerCase()
}

export interface ContentSecurityPolicyOptions {
  /** Further origins the app may call (`CSP_CONNECT_EXTRA`, already parsed). */
  connectExtra?: string[]
}

/** The directives of the policy. */
export function contentSecurityPolicy(options: ContentSecurityPolicyOptions = {}): CspDirectives {
  const connect = [
    "'self'",
    githubRawOrigin,
    ...assistantProviderOrigins(),
    ...localOrigins,
    ...(options.connectExtra ?? []),
  ]
  return {
    'default-src': ["'self'"],
    // Shiki highlights code with WebAssembly.
    'script-src': ["'self'", "'wasm-unsafe-eval'"],
    // CodeMirror, Mermaid and KaTeX set inline styles.
    'style-src': ["'self'", "'unsafe-inline'"],
    // Images of a note may come from anywhere, as in the desktop app.
    'img-src': ["'self'", 'data:', 'blob:', 'https:', 'http:'],
    'media-src': ["'self'", 'data:', 'blob:'],
    'font-src': ["'self'", 'data:'],
    'worker-src': ["'self'", 'blob:'],
    'connect-src': [...new Set(connect)],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  }
}

/** Header value, written as Shield (helmet) writes it: `name sources;name sources`. */
export function serializeContentSecurityPolicy(directives: CspDirectives): string {
  return Object.entries(directives)
    .map(([name, sources]) => [name, ...sources].join(' '))
    .join(';')
}
