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
 */
export interface SearchIndexerOptions {
  index: NoteSearchIndex
  /** The live notes (summaries: no body needed). */
  notes: () => readonly VersionedNote[]
  /** Reads full notes, bodies included; missing ones are left out. */
  read: (ids: readonly string[]) => Promise<Note[]>
  /** Called whenever the index changed. */
  onChange: () => void
  /** Called when a forced build starts (`true`) and ends (`false`). */
  onBuilding?: (building: boolean) => void
  batchSize?: number
  /** Schedules a batch; returns its cancel function (`whenIdle` by default). */
  schedule?: (callback: () => void) => () => void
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
  const { index, notes, read, onChange, onBuilding, batchSize = 250, schedule = whenIdle } = options
  let cancel: (() => void) | null = null
  /** Bumped by `stop`: reads started before are not indexed. */
  let generation = 0
  /** Refreshes and batches run one after the other. */
  let queue: Promise<void> = Promise.resolve()
  /** Forced builds queued or running. */
  let forced = 0

  function setForced(change: number): void {
    forced += change
    onBuilding?.(forced > 0)
  }

  function enqueue(work: () => Promise<void>): Promise<void> {
    queue = queue.then(work).catch(() => undefined)
    return queue
  }

  function stop(): void {
    cancel?.()
    cancel = null
    generation += 1
  }

  /** Reads and indexes at most `limit` stale notes; returns whether some are left. */
  async function indexStale(limit: number, started: number): Promise<boolean> {
    if (started !== generation) return false
    const pruned = index.prune(notes())
    const ids = index.staleIds(notes())
    const fetched = ids.length > 0 ? await read(ids.slice(0, limit)) : []
    if (started !== generation) return false
    index.put(fetched)
    if (pruned || fetched.length > 0) onChange()
    return ids.length > limit
  }

  function step(): void {
    cancel = null
    const started = generation
    void enqueue(async () => {
      if (await indexStale(batchSize, started)) cancel ??= schedule(step)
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
      await indexStale(Infinity, started)
    }).finally(() => {
      if (now) setForced(-1)
    })
  }

  return { refresh, stop }
}
