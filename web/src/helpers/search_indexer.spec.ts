import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Note } from '@calepin/shared'
import { NoteSearchIndex } from './search_index'
import { createSearchIndexer } from './search_indexer'

function note(id: number): Note {
  return { id: `n${id}`, title: `Note ${id}`, body: 'text', updated_at: '1', revision: 1 } as Note
}

const many = Array.from({ length: 25 }, (_, id) => note(id))

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function indexer(notes: readonly Note[]) {
  const index = new NoteSearchIndex()
  const onChange = vi.fn()
  return {
    index,
    onChange,
    indexer: createSearchIndexer({ index, notes: () => notes, onChange, batchSize: 10 }),
  }
}

test('indexes a few changed notes at once', () => {
  const { index, onChange, indexer: subject } = indexer(many.slice(0, 5))

  subject.refresh(false)

  expect(index.size).toBe(5)
  expect(onChange).toHaveBeenCalledOnce()
})

test('indexes many notes in idle batches', () => {
  const { index, onChange, indexer: subject } = indexer(many)

  subject.refresh(false)
  expect(index.size).toBe(0)
  vi.advanceTimersToNextTimer()
  expect(index.size).toBe(10)
  vi.runAllTimers()

  expect(index.size).toBe(25)
  expect(onChange).toHaveBeenCalledTimes(3)
})

test('finishes the build at once when a search needs it', () => {
  const { index, indexer: subject } = indexer(many)
  subject.refresh(false)
  vi.advanceTimersToNextTimer()

  subject.refresh(true)

  expect(index.size).toBe(25)
  expect(vi.getTimerCount()).toBe(0)
})

test('schedules one batch at a time and cancels it on stop', () => {
  const { index, indexer: subject } = indexer(many)

  subject.refresh(false)
  subject.refresh(false)
  expect(vi.getTimerCount()).toBe(1)
  subject.stop()
  vi.runAllTimers()

  expect(index.size).toBe(0)
})

test('reports no change when the index is up to date', () => {
  const { onChange, indexer: subject } = indexer([])

  subject.refresh(true)

  expect(onChange).not.toHaveBeenCalled()
})
