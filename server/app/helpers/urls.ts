/**
 * Builds an absolute link to a SPA route with query parameters.
 */
export function appLink(
  baseUrl: string,
  path: string,
  params: Record<string, string> = {}
): string {
  const url = new URL(path.replace(/^\//, ''), baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`)
  url.search = new URLSearchParams(params).toString()
  return url.toString()
}
