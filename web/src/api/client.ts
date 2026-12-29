import { ApiError, toApiError } from '@/api/errors'
import { csrfHeaders, httpFetch } from '@/api/transport'
import { retryAfterMs } from '@/helpers/retry_after'
import { i18n } from '@/i18n'

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE'

/**
 * JSON requests to the API: CSRF header, JSON and error translation. The
 * server answers its messages in the language shown, not the browser's. The
 * request itself leaves through `httpFetch` (web or desktop transport).
 */
export async function apiRequest<T>(
  method: Method,
  path: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...extraHeaders,
    Accept: 'application/json',
    'Accept-Language': i18n.global.locale.value,
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  if (method !== 'GET') {
    Object.assign(headers, csrfHeaders())
  }

  let response: Response
  try {
    response = await httpFetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'E_NETWORK')
  }

  const payload: unknown = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const wait = response.status === 429 ? retryAfterMs(response.headers, Date.now()) : null
    throw toApiError(response.status, payload, wait)
  }
  return payload as T
}
