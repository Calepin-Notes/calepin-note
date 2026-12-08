import {
  expectedUserHeader,
  type SyncMutation,
  type SyncPullResponse,
  type SyncPushResponse,
} from '@calepin/shared'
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

/**
 * Header naming the user this tab believes is signed in: the server answers
 * 409 E_SESSION_USER_MISMATCH when the session cookie is another account's.
 */
export function expectedUserHeaders(userId: string): Record<string, string> {
  return { [expectedUserHeader]: userId }
}

export const syncApi = {
  async push(mutations: SyncMutation[], expectedUser: string): Promise<SyncPushResponse> {
    return unwrapData(
      await apiRequest<SyncPushResponse | { data: SyncPushResponse }>(
        'POST',
        '/api/sync/push',
        { mutations },
        expectedUserHeaders(expectedUser)
      )
    )
  },
  async pull(since: number, limit: number, expectedUser: string): Promise<SyncPullResponse> {
    const query = new URLSearchParams({ since: String(since), limit: String(limit) })
    return unwrapData(
      await apiRequest<SyncPullResponse | { data: SyncPullResponse }>(
        'GET',
        `/api/sync/pull?${query}`,
        undefined,
        expectedUserHeaders(expectedUser)
      )
    )
  },
}

/** The sync endpoints on behalf of `userId`, as the engine calls them. */
export function syncTransportFor(userId: string): SyncTransport {
  return {
    push: (mutations) => syncApi.push(mutations, userId),
    pull: (since, limit) => syncApi.pull(since, limit, userId),
  }
}
