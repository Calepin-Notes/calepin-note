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

/** Resolves to `null` after `ms`; `cancel` stops the timer once the answer is in. */
function deadline(ms: number): { expired: Promise<null>; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined
  const expired = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms)
  })
  return { expired, cancel: () => clearTimeout(timer) }
}

/** Never throws and never waits longer than the timeout. No request at all while offline. */
export async function fetchUrlTitle(url: string, options: UrlTitleOptions = {}): Promise<string | null> {
  if (!navigator.onLine || !allowsTitleLookup(url)) return null
  const body: UrlTitleRequest = { url }
  const { expired, cancel } = deadline(options.timeoutMs ?? urlTitleTimeoutMs)
  const answer = apiRequest<UrlTitleResponse>('POST', '/api/url-title', body).then(
    (response) => (typeof response?.title === 'string' ? response.title : null),
    () => null
  )
  try {
    return await Promise.race([answer, expired])
  } finally {
    cancel()
  }
}
