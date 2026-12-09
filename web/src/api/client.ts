import { readCookie } from '@/helpers/cookies'
import { ApiError, toApiError } from '@/api/errors'

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE'

/**
 * CSRF header of a state-changing request, from the XSRF-TOKEN cookie
 * (empty when there is none). Also used by the real-time client for its
 * subscribe requests.
 */
export function csrfHeaders(): Record<string, string> {
  const xsrf = readCookie(document.cookie, 'XSRF-TOKEN')
  return xsrf ? { 'X-XSRF-TOKEN': xsrf } : {}
}

/**
 * The only place of the SPA that talks HTTP (outside the future sync engine):
 * session cookie, CSRF header, JSON and error translation.
 */
export async function apiRequest<T>(
  method: Method,
  path: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {}
): Promise<T> {
  const headers: Record<string, string> = { ...extraHeaders, Accept: 'application/json' }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  if (method !== 'GET') {
    Object.assign(headers, csrfHeaders())
  }

  let response: Response
  try {
    response = await fetch(path, {
      method,
      headers,
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'E_NETWORK')
  }

  const payload: unknown = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    throw toApiError(response.status, payload)
  }
  return payload as T
}
