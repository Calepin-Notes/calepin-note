/**
 * Response headers of everything a public link serves (SPEC §8.8): the page
 * of a shared note and its API answers stay out of search engines and of
 * shared caches.
 */
export const publicShareHeaders = {
  robots: { name: 'X-Robots-Tag', value: 'noindex, nofollow' },
  /** JSON answers, errors included: never stored, so a revoked link stops at once. */
  cacheControl: { name: 'Cache-Control', value: 'private, no-store' },
} as const
