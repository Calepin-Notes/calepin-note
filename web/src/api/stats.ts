import type { TaskChecksResponse } from '@calepin/shared'
import { apiRequest } from '@/api/client'
import { expectedUserHeaders, unwrapData } from '@/api/sync'

/** The statistics endpoint, as the stats store calls it (fakes in tests). */
export interface StatsTransport {
  /** `since` is `null` on the very first call, then the last `next_since`, verbatim. */
  taskChecks(since: string | null): Promise<TaskChecksResponse>
}

/**
 * Tasks checked, computed by the server from the history of the notes
 * (SPEC §8.4). `since` is inclusive: the answer repeats the entries written
 * at that instant, so the caller stores them by id.
 */
export const statsApi = {
  async taskChecks(since: string | null, expectedUser: string): Promise<TaskChecksResponse> {
    // URLSearchParams encodes the `+` of a `+hh:mm` offset.
    const query = since === null ? '' : `?${new URLSearchParams({ since })}`
    return unwrapData(
      await apiRequest<TaskChecksResponse | { data: TaskChecksResponse }>(
        'GET',
        `/api/stats/task-checks${query}`,
        undefined,
        expectedUserHeaders(expectedUser)
      )
    )
  },
}

/** The statistics endpoint on behalf of `userId`. */
export function statsTransportFor(userId: string): StatsTransport {
  return { taskChecks: (since) => statsApi.taskChecks(since, userId) }
}
