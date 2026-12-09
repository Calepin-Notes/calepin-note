import { expect, test, vi } from 'vitest'
import type { Note } from '@calepin/shared'
import { NoteSearchIndex } from './search_index'
import { createSearchIndexer, retryDelay } from './search_indexer'

function note(id: number): Note {
  return { id: `n${id}`, title: `Note ${id}`, body: 'text', updated_at: '1', revision: 1 } as Note
}

const many = Array.from({ length: 25 }, (_, id) => note(id))

/** Idle callbacks, run by the test one at a time. */
function idleQueue() {
  const pending: (() => void)[] = []
  return {
    pending,
    schedule: (callback: () => void) => {
      pending.push(callback)
      return () => pending.splice(pending.indexOf(callback), 1)
    },
    /** Runs the next idle callback and lets its read settle. */
    async runNext() {
      pending.shift()?.()
      await new Promise((resolve) => setTimeout(resolve, 0))
    },
  }
}

function indexer(notes: readonly Note[]) {
  const index = new NoteSearchIndex()
  const onChange = vi.fn()
  const onBuilding = vi.fn()
  const byId = new Map(notes.map((item) => [item.id, item]))
  const read = vi.fn(async (ids: readonly string[]) =>
    ids.map((id) => byId.get(id)).filter((item) => item !== undefined)
  )
  // The list holds summaries: the indexer must not need their bodies.
  const summaries = notes.map(({ id, revision, updated_at }) => ({ id, revision, updated_at }))
  const idle = idleQueue()
  const subject = createSearchIndexer({
    index,
    notes: () => summaries,
    read,
    onChange,
    onBuilding,
    batchSize: 10,
    schedule: idle.schedule,
  })
  return { index, onChange, onBuilding, read, idle, indexer: subject }
}

test('indexes a few changed notes at once, reading their bodies', async () => {
  const { index, onChange, read, indexer: subject } = indexer(many.slice(0, 5))

  await subject.refresh(false)

  expect(index.size).toBe(5)
  expect(read).toHaveBeenCalledWith(['n0', 'n1', 'n2', 'n3', 'n4'])
  expect(index.body('n0')).toBe('text')
  expect(onChange).toHaveBeenCalledOnce()
})

test('indexes many notes in idle batches', async () => {
  const { index, onChange, idle, indexer: subject } = indexer(many)

  await subject.refresh(false)
  expect(index.size).toBe(0)
  await idle.runNext()
  expect(index.size).toBe(10)
  await idle.runNext()
  await idle.runNext()

  expect(idle.pending).toHaveLength(0)
  expect(index.size).toBe(25)
  expect(onChange).toHaveBeenCalledTimes(3)
})

test('finishes the build at once when a search needs it, flagged while it runs', async () => {
  const { index, onBuilding, idle, indexer: subject } = indexer(many)
  await subject.refresh(false)
  await idle.runNext()

  const done = subject.refresh(true)
  expect(onBuilding).toHaveBeenLastCalledWith(true)
  await done

  expect(index.size).toBe(25)
  expect(onBuilding).toHaveBeenLastCalledWith(false)
  expect(idle.pending).toHaveLength(0)
})

test('schedules one batch at a time and cancels it on stop', async () => {
  const { index, idle, indexer: subject } = indexer(many)

  await subject.refresh(false)
  await subject.refresh(false)
  expect(idle.pending).toHaveLength(1)
  subject.stop()

  expect(index.size).toBe(0)
})

test('drops what a read started before stop returns', async () => {
  const { index, indexer: subject } = indexer(many.slice(0, 3))

  const done = subject.refresh(true)
  subject.stop()
  await done

  expect(index.size).toBe(0)
})

test('reports no change when the index is up to date', async () => {
  const { onChange, read, indexer: subject } = indexer([])

  await subject.refresh(true)

  expect(onChange).not.toHaveBeenCalled()
  expect(read).not.toHaveBeenCalled()
})

/** An indexer whose reads fail until `heal` is called; retries are run by the test. */
function failingIndexer(notes: readonly Note[]) {
  const index = new NoteSearchIndex()
  const onBuilding = vi.fn()
  const onFailure = vi.fn()
  let broken = true
  const read = vi.fn(async (ids: readonly string[]) => {
    if (broken) throw new Error('read failed')
    return notes.filter((item) => ids.includes(item.id))
  })
  const retries: (() => void)[] = []
  const attempts: number[] = []
  const retry = vi.fn((callback: () => void, attempt: number) => {
    retries.push(callback)
    attempts.push(attempt)
    return () => retries.splice(retries.indexOf(callback), 1)
  })
  const summaries = notes.map(({ id, revision, updated_at }) => ({ id, revision, updated_at }))
  const subject = createSearchIndexer({
    index,
    notes: () => summaries,
    read,
    onChange: vi.fn(),
    onBuilding,
    onFailure,
    retry,
    maxRetries: 2,
  })
  /** Runs the pending retry and lets its read settle. */
  async function runRetry() {
    retries.shift()?.()
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  return {
    index,
    onBuilding,
    onFailure,
    read,
    attempts,
    retries,
    runRetry,
    heal: () => (broken = false),
    indexer: subject,
  }
}

test('stays building while a failed read waits for its retry', async () => {
  const { index, onBuilding, indexer: subject } = failingIndexer(many.slice(0, 3))

  await subject.refresh(true)

  expect(index.size).toBe(0)
  expect(onBuilding).toHaveBeenLastCalledWith(true)
})

test('retries a failed read with a growing delay, then indexes the notes', async () => {
  const { index, onBuilding, attempts, runRetry, heal, indexer: subject } = failingIndexer(many.slice(0, 3))
  await subject.refresh(true)
  await runRetry()
  expect(attempts).toEqual([1, 2])

  heal()
  await runRetry()

  expect(index.size).toBe(3)
  expect(onBuilding).toHaveBeenLastCalledWith(false)
})

test('reports the failure once the retries are spent, and stays building', async () => {
  const { onBuilding, onFailure, retries, runRetry, indexer: subject } = failingIndexer(many.slice(0, 3))
  await subject.refresh(true)
  await runRetry()
  expect(onFailure).not.toHaveBeenCalled()

  await runRetry()

  expect(onFailure).toHaveBeenCalledOnce()
  expect(retries).toHaveLength(0)
  expect(onBuilding).toHaveBeenLastCalledWith(true)
})

test('keeps the notes of a failed read for the next refresh', async () => {
  const { index, onBuilding, heal, indexer: subject } = failingIndexer(many.slice(0, 3))
  await subject.refresh(false)

  heal()
  await subject.refresh(false)

  expect(index.size).toBe(3)
  expect(onBuilding).toHaveBeenLastCalledWith(false)
})

test('forgets a failure and its retry on stop', async () => {
  const { onBuilding, retries, indexer: subject } = failingIndexer(many.slice(0, 3))
  await subject.refresh(true)

  subject.stop()

  expect(retries).toHaveLength(0)
  expect(onBuilding).toHaveBeenLastCalledWith(false)
})

test('waits longer before each retry', () => {
  expect([1, 2, 3].map(retryDelay)).toEqual([1000, 2000, 4000])
})
