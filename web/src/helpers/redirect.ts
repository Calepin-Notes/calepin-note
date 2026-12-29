import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router'

/**
 * Only allows in-app paths as post-login redirect (no open redirect).
 */
export function safeRedirect(value: unknown, fallback = '/'): string {
  if (typeof value !== 'string') {
    return fallback
  }
  const isInternal = value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')
  return isInternal ? value : fallback
}

/** The page shown, asked for again: the route guard runs even though nothing changes. */
export function sameAddress(
  route: Pick<RouteLocationNormalized, 'path' | 'query' | 'hash'>
): RouteLocationRaw & { force: true } {
  return { path: route.path, query: route.query, hash: route.hash, force: true }
}
