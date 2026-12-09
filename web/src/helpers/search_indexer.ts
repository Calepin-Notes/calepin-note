import type { Note } from '@calepin/shared'
import { whenIdle } from './idle'
import type { NoteSearchIndex } from './search_index'

/**
 * Keeps the note search index in step with the library (SPEC §8.5, §12:
 * 5,000 notes). Few changed notes (typing, a small sync pull) are indexed
 * at once; many (opening the library, a large pull) in idle-time batches,
 * so the interface never freezes. A search that needs the index finishes
 * the build at once (`refresh(true)`): results are never partial.
 */
export interface SearchIndexerOptions {
  index: NoteSearchIndex
  notes: () => readonly Note[]
  /** Called whenever the index changed. */
  onChange: () => void
  batchSize?: number
  /** Schedules a batch; returns its cancel function (`whenIdle` by default). */
  schedule?: (callback: () => void) => () => void
}

export interface SearchIndexer {
  /** Brings the index up to date, at once when `now`, otherwise as cheaply as possible. */
  refresh(now: boolean): void
  /** Cancels a pending batch. */
  stop(): void
}

export function createSearchIndexer(options: SearchIndexerOptions): SearchIndexer {
  const { index, notes, onChange, batchSize = 250, schedule = whenIdle } = options
  let cancel: (() => void) | null = null

  function stop(): void {
    cancel?.()
    cancel = null
  }

  function step(): void {
    cancel = null
    if (index.update(notes(), batchSize)) onChange()
    if (index.staleCount(notes()) > 0) cancel = schedule(step)
  }

  function refresh(now: boolean): void {
    const current = notes()
    if (!now && index.staleCount(current) > batchSize) {
      cancel ??= schedule(step)
      return
    }
    stop()
    if (index.update(current)) onChange()
  }

  return { refresh, stop }
}
