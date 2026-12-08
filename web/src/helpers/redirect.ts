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
