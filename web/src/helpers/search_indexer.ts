import type { Note } from '@calepin/shared'
import { whenIdle } from './idle'
import type { NoteSearchIndex, VersionedNote } from './search_index'

/**
 * Keeps the note search index in step with the library (SPEC §8.5, §12:
 * 5,000 notes). The library lists notes without their bodies: the stale
 * ones are read from Dexie (`read`) and indexed. Few changed notes (typing,
 * a small sync pull) are indexed at once; many (opening the library, a
 * large pull) in idle-time batches, so the interface never freezes. A
 * search that needs the index finishes the build at once (`refresh(true)`);
 * `building` stays true until it is done, so results are never partial.
 * A failed read leaves its notes stale: `building` stays true while they
 * are read again after a growing delay, and the failure is reported once
 * the retries are spent (a later refresh still tries again).
 */
export interface SearchIndexerOptions {
  index: NoteSearchIndex
  /** The live notes (summaries: no body needed). */
  notes: () => readonly VersionedNote[]
  /** Reads full notes, bodies included; missing ones are left out. */
  read: (ids: readonly string[]) => Promise<Note[]>
  /** Called whenever the index changed. */
  onChange: () => void
  /**
   * Called when the index starts (`true`) or stops (`false`) lagging behind
   * a search: a forced build runs, or a failed read waits to be retried.
   */
  onBuilding?: (building: boolean) => void
  /** Called once the retries of a failed read are spent. */
  onFailure?: (error: unknown) => void
  batchSize?: number
  /** Schedules a batch; returns its cancel function (`whenIdle` by default). */
  schedule?: (callback: () => void) => () => void
  /** Schedules the retry number `attempt` (1-based); returns its cancel function. */
  retry?: (callback: () => void, attempt: number) => () => void
  /** Retries of a failed read before it is reported (3 by default). */
  maxRetries?: number
}

/** Delay before the retry number `attempt` (1-based) of a failed read: 1 s, 2 s, 4 s… */
export function retryDelay(attempt: number): number {
  return 1000 * 2 ** (attempt - 1)
}

function retryLater(callback: () => void, attempt: number): () => void {
  const handle = setTimeout(callback, retryDelay(attempt))
  return () => clearTimeout(handle)
}

export interface SearchIndexer {
  /**
   * Brings the index up to date, at once when `now`, otherwise as cheaply
   * as possible; resolves once this refresh's work is indexed.
   */
  refresh(now: boolean): Promise<void>
  /** Cancels a pending batch; reads already running are dropped. */
  stop(): void
}

export function createSearchIndexer(options: SearchIndexerOptions): SearchIndexer {
  const { index, notes, read, onChange, onBuilding, onFailure } = options
  const { batchSize = 250, schedule = whenIdle, retry = retryLater, maxRetries = 3 } = options
  let cancel: (() => void) | null = null
  /** Bumped by `stop`: reads started before are not indexed. */
  let generation = 0
  /** Refreshes and batches run one after the other. */
  let queue: Promise<void> = Promise.resolve()
  /** Forced builds queued or running. */
  let forced = 0
  /** Reads failed in a row since the last one that worked. */
  let failures = 0
  let cancelRetry: (() => void) | null = null

  function reportBuilding(): void {
    onBuilding?.(forced > 0 || failures > 0)
  }

  function setForced(change: number): void {
    forced += change
    reportBuilding()
  }

  /** Read failures are handled by `attempt`; anything else still rejects to the caller. */
  function enqueue(work: () => Promise<void>): Promise<void> {
    const run = queue.then(work)
    queue = run.catch(() => undefined)
    return run
  }

  function stop(): void {
    cancel?.()
    cancel = null
    cancelRetry?.()
    cancelRetry = null
    generation += 1
    if (failures === 0) return
    failures = 0
    reportBuilding()
  }

  /** A read failed: its notes stay stale; read them again later, or report it. */
  function failed(error: unknown, started: number): void {
    if (started !== generation) return
    failures += 1
    reportBuilding()
    if (failures > maxRetries) return onFailure?.(error)
    cancelRetry ??= retry(() => {
      cancelRetry = null
      void refresh(false)
    }, failures)
  }

  function succeeded(): void {
    if (failures === 0) return
    cancelRetry?.()
    cancelRetry = null
    failures = 0
    reportBuilding()
  }

  /** Reads and indexes at most `limit` stale notes; returns whether some are left. */
  async function indexStale(limit: number, started: number): Promise<boolean> {
    if (started !== generation) return false
    const pruned = index.prune(notes())
    const ids = index.staleIds(notes())
    const fetched = ids.length > 0 ? await read(ids.slice(0, limit)) : []
    if (started !== generation) return false
    index.put(fetched)
    succeeded()
    if (pruned || fetched.length > 0) onChange()
    return ids.length > limit
  }

  /** Runs `indexStale`; a failed read is handled here, never rejected to the caller. */
  async function attempt(limit: number, started: number): Promise<boolean> {
    try {
      return await indexStale(limit, started)
    } catch (error) {
      failed(error, started)
      return false
    }
  }

  function step(): void {
    cancel = null
    const started = generation
    void enqueue(async () => {
      if (await attempt(batchSize, started)) cancel ??= schedule(step)
    })
  }

  function refresh(now: boolean): Promise<void> {
    if (!now && index.staleCount(notes()) > batchSize) {
      cancel ??= schedule(step)
      return queue
    }
    cancel?.()
    cancel = null
    if (now) setForced(1)
    const started = generation
    return enqueue(async () => {
      await attempt(Infinity, started)
    }).finally(() => {
      if (now) setForced(-1)
    })
  }

  return { refresh, stop }
}
