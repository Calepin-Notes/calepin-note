import type { TaskCheck, TaskChecksResponse, Uuid } from '@calepin/shared'
import type { LocalDatabase } from './database'

/**
 * Local cache of the tasks checked (SPEC §8.4): what the activity
 * statistics show offline. Computed by the server, so device-local: never
 * synced, no outbox entry. The fetch cursor lives in `sync_state`.
 */

/** `sync_state` keys of the cache. */
export const taskChecksStateKeys = {
  /** `next_since` of the last answer, sent back on the next visit. */
  since: 'stats.task_checks_since',
  /** When the cache was last brought up to date with the server. */
  fetchedAt: 'stats.task_checks_fetched_at',
  /** When the cache was last read again from the whole history. */
  rebuiltAt: 'stats.task_checks_rebuilt_at',
} as const

export interface TaskChecksCacheState {
  /** `null` until a first page was stored. */
  since: string | null
  /** `null` until a fetch went through to its last page. */
  fetchedAt: string | null
  /** `null` until the whole history was asked for. */
  rebuiltAt: string | null
}

export function readTaskChecks(db: LocalDatabase): Promise<TaskCheck[]> {
  return db.task_checks.toArray()
}

export async function readTaskChecksState(db: LocalDatabase): Promise<TaskChecksCacheState> {
  const [since, fetchedAt, rebuiltAt] = await db.sync_state.bulkGet([
    taskChecksStateKeys.since,
    taskChecksStateKeys.fetchedAt,
    taskChecksStateKeys.rebuiltAt,
  ])
  const text = (value: unknown) => (typeof value === 'string' ? value : null)
  return {
    since: text(since?.value),
    fetchedAt: text(fetchedAt?.value),
    rebuiltAt: text(rebuiltAt?.value),
  }
}

/**
 * Stores one answer of the server with its cursor, atomically. Entries are
 * keyed by `id`: the ones the server sends again (it reads the last
 * few minutes twice) replace themselves instead of counting twice.
 */
export async function saveTaskChecksPage(
  db: LocalDatabase,
  page: Pick<TaskChecksResponse, 'checks' | 'next_since'>
): Promise<void> {
  await db.transaction('rw', db.task_checks, db.sync_state, async () => {
    await db.task_checks.bulkPut(page.checks)
    await db.sync_state.put({ key: taskChecksStateKeys.since, value: page.next_since })
  })
}

/** Records that the cache is up to date as of `fetchedAt`. */
export async function markTaskChecksFetched(db: LocalDatabase, fetchedAt: string): Promise<void> {
  await db.sync_state.put({ key: taskChecksStateKeys.fetchedAt, value: fetchedAt })
}

export interface TaskChecksRebuild {
  at: string
  /** The entries cached before the rebuild that the server did not send again. */
  gone: readonly Uuid[]
}

/** Records a rebuild and drops the entries the server no longer has, atomically. */
export async function finishTaskChecksRebuild(
  db: LocalDatabase,
  { at, gone }: TaskChecksRebuild
): Promise<void> {
  await db.transaction('rw', db.task_checks, db.sync_state, async () => {
    await db.task_checks.bulkDelete([...gone])
    await db.sync_state.put({ key: taskChecksStateKeys.rebuiltAt, value: at })
  })
}

/** Drops the entries written before `cutoff` (older than the history window). */
export async function pruneTaskChecks(db: LocalDatabase, cutoff: string): Promise<number> {
  return db.task_checks.where('at').below(cutoff).delete()
}
