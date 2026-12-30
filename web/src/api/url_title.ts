import type { UrlTitleRequest, UrlTitleResponse } from '@calepin/shared'
import { apiRequest } from '@/api/client'
import { allowsTitleLookup } from '@/helpers/url_paste'

/**
 * Title of the page behind a pasted address (SPEC §8.2), read by the
 * server. A convenience, never an error for the user: offline, signed out,
 * throttled, too slow or unreadable all answer `null`, and nothing is
 * queued for later. An address with a query string is never sent
 * (`allowsTitleLookup`).
 */
export const urlTitleTimeoutMs = 8_000

export interface UrlTitleOptions {
  timeoutMs?: number
}

/**
 * Never throws and never waits longer than the timeout, which also stops the
 * request. No request at all while offline.
 */
export async function fetchUrlTitle(url: string, options: UrlTitleOptions = {}): Promise<string | null> {
  if (!navigator.onLine || !allowsTitleLookup(url)) return null
  const body: UrlTitleRequest = { url }
  const signal = AbortSignal.timeout(options.timeoutMs ?? urlTitleTimeoutMs)
  try {
    const answer = await apiRequest<UrlTitleResponse>('POST', '/api/url-title', body, {}, { signal })
    return typeof answer?.title === 'string' ? answer.title : null
  } catch {
    return null
  }
}
