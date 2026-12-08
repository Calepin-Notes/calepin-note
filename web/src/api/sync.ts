import type { SyncMutation, SyncPullResponse, SyncPushResponse } from '@calepin/shared'
import { apiRequest } from '@/api/client'

/** The two sync endpoints, as used by the sync engine (fakes in tests). */
export interface SyncTransport {
  push(mutations: SyncMutation[]): Promise<SyncPushResponse>
  pull(since: number, limit: number): Promise<SyncPullResponse>
}

/**
 * Accepts the shared contract as the body, or wrapped in `{ data }` (the
 * shape of AdonisJS `serialize()`), so the client works with either.
 */
export function unwrapData<T extends object>(body: T | { data: T }): T {
  return 'data' in body && typeof body.data === 'object' && body.data !== null ? body.data : (body as T)
}

export const syncApi: SyncTransport = {
  async push(mutations) {
    return unwrapData(await apiRequest<SyncPushResponse | { data: SyncPushResponse }>('POST', '/api/sync/push', { mutations }))
  },
  async pull(since, limit) {
    const query = new URLSearchParams({ since: String(since), limit: String(limit) })
    return unwrapData(await apiRequest<SyncPullResponse | { data: SyncPullResponse }>('GET', `/api/sync/pull?${query}`))
  },
}
