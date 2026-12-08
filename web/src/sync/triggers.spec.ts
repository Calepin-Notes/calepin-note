import { afterEach, beforeEach, expect, test, vi, type Mock } from 'vitest'
import { freshTestDatabase, closeTestDatabase } from '@/db/test_database'
import { writeEntities } from '@/db/writes'
import { buildNotebook } from '@/helpers/entities'
import { SyncTriggers, type TriggerHandlers } from './triggers'

let triggers: SyncTriggers
let handlers: TriggerHandlers & { run: Mock<() => void> }
let writesAllowed: boolean

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  writesAllowed = true
  handlers = {
    run: vi.fn<() => void>(),
    onOffline: vi.fn(),
    onOnline: vi.fn(),
    allowsWriteTrigger: () => writesAllowed,
  }
  triggers = new SyncTriggers(handlers)
  triggers.attach()
})
afterEach(() => {
  triggers.detach()
  vi.useRealTimers()
})

test('runs at the planned delay', () => {
  triggers.reschedule(30_000)

  vi.advanceTimersByTime(29_999)
  expect(handlers.run).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(handlers.run).toHaveBeenCalledTimes(1)
})

test('a trigger brings a later run forward but never delays a sooner one', () => {
  triggers.reschedule(30_000)
  triggers.schedule(2_000)
  vi.advanceTimersByTime(2_000)
  expect(handlers.run).toHaveBeenCalledTimes(1)

  triggers.reschedule(1_000)
  triggers.schedule(2_000)
  vi.advanceTimersByTime(1_000)
  expect(handlers.run).toHaveBeenCalledTimes(2)
})

test('going back online runs at once and reports it', () => {
  triggers.reschedule(300_000)

  window.dispatchEvent(new Event('online'))
  vi.advanceTimersByTime(0)

  expect(handlers.onOnline).toHaveBeenCalled()
  expect(handlers.run).toHaveBeenCalledTimes(1)
})

test('going offline is reported', () => {
  window.dispatchEvent(new Event('offline'))

  expect(handlers.onOffline).toHaveBeenCalled()
})

test('coming back to the foreground runs at once', () => {
  triggers.reschedule(30_000)

  document.dispatchEvent(new Event('visibilitychange'))
  vi.advanceTimersByTime(0)

  expect(handlers.run).toHaveBeenCalledTimes(1)
})

test('runs 2 s after the last local write, unless backing off', async () => {
  vi.useRealTimers()
  const db = await freshTestDatabase()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  const notebook = buildNotebook({ userId: 'u', id: 'b', now: '2026-12-08T00:00:00.000Z' }, { name: 'A', parentId: null, position: 1 })
  triggers.reschedule(30_000)

  await writeEntities(db, [{ entity: 'notebooks', record: notebook }])
  vi.advanceTimersByTime(2_000)
  writesAllowed = false
  triggers.reschedule(30_000)
  await writeEntities(db, [{ entity: 'notebooks', record: notebook }])
  vi.advanceTimersByTime(2_000)
  closeTestDatabase()

  expect(handlers.run).toHaveBeenCalledTimes(1)
})

test('detached triggers never run', () => {
  triggers.reschedule(1_000)
  triggers.detach()

  triggers.reschedule(1_000)
  window.dispatchEvent(new Event('online'))
  vi.advanceTimersByTime(10_000)

  expect(handlers.run).not.toHaveBeenCalled()
})
