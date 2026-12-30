import { basename, sep } from 'node:path'
import { locales, manifestFileName } from '@calepin/shared'

/** Kept a year: Vite puts a hash of the content in every file name under assets/. */
const hashedAssetCacheControl = 'public, max-age=31536000, immutable'

/** Checked again each time: a new build replaces them under the same name. */
const revalidatedFiles = new Set(['sw.js', ...locales.map(manifestFileName)])

/**
 * Extra headers of a file of `public/` (the SPA build), served by the static
 * middleware before the router, hence before Shield.
 * - `.html` (the SPA document, also at `/`): the security headers Shield
 *   sets on routes, CSP included, and no stale copy.
 * - `assets/`: cached for good.
 * - the service worker and the manifests: revalidated.
 */
export function staticFileHeaders(
  path: string,
  contentSecurityPolicy: string
): Record<string, string> {
  const name = basename(path)
  if (name.endsWith('.html')) {
    return {
      'Content-Security-Policy': contentSecurityPolicy,
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
    }
  }
  if (path.includes(`${sep}assets${sep}`)) {
    return { 'Cache-Control': hashedAssetCacheControl }
  }
  if (revalidatedFiles.has(name)) {
    return { 'Cache-Control': 'no-cache' }
  }
  return {}
}
