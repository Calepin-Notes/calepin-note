import {
  expectedUserHeader,
  pullIncludeActivityParam,
  pullIncludeAssistantPromptsParam,
  pullIncludeAttachmentsParam,
  pullIncludeSharesParam,
  syncClientHeader,
  type SyncMutation,
  type SyncPullResponse,
  type SyncPushResponse,
} from '@calepin/shared'
import { apiRequest } from '@/api/client'
import { newId } from '@/helpers/clock'

/**
 * Id of this tab as a sync client, sent with each push
 * (`syncClientHeader`): the `changed` signal the push causes comes back
 * with it as `origin`, and this tab ignores it (its cycle pulls anyway).
 * Module state on purpose: one id per loaded app.
 */
export const syncClientId = newId()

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
        { ...expectedUserHeaders(expectedUser), [syncClientHeader]: syncClientId }
      )
    )
  },
  async pull(since: number, limit: number, expectedUser: string): Promise<SyncPullResponse> {
    const query = new URLSearchParams({
      since: String(since),
      limit: String(limit),
      [pullIncludeActivityParam]: 'true',
      [pullIncludeAttachmentsParam]: '1',
      [pullIncludeSharesParam]: '1',
      [pullIncludeAssistantPromptsParam]: '1',
    })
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
