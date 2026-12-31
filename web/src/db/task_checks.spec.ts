import { afterEach, beforeEach, expect, test } from 'vitest'
import type { TaskCheck } from '@calepin/shared'
import type { LocalDatabase } from './database'
import {
  finishTaskChecksRebuild,
  markTaskChecksFetched,
  pruneTaskChecks,
  readTaskChecks,
  readTaskChecksState,
  saveTaskChecksPage,
} from './task_checks'
import { closeTestDatabase, freshTestDatabase } from './test_database'

let db: LocalDatabase

beforeEach(async () => {
  db = await freshTestDatabase()
})
afterEach(closeTestDatabase)

const check = (id: string, at: string, count = 1): TaskCheck => ({ id, at, count })

test('starts empty, with no cursor and no fetch date', async () => {
  expect(await readTaskChecks(db)).toEqual([])
  expect(await readTaskChecksState(db)).toEqual({ since: null, fetchedAt: null, rebuiltAt: null })
})

test('stores a page with its cursor', async () => {
  const checks = [check('a', '2026-12-01T10:00:00.000Z', 2), check('b', '2026-12-02T10:00:00.000Z')]

  await saveTaskChecksPage(db, { checks, next_since: '2026-12-02T10:00:00.000Z' })

  expect(await readTaskChecks(db)).toEqual(checks)
  expect((await readTaskChecksState(db)).since).toBe('2026-12-02T10:00:00.000Z')
})

test('an entry sent again replaces itself instead of counting twice', async () => {
  await saveTaskChecksPage(db, {
    checks: [check('a', '2026-12-01T10:00:00.000Z', 2)],
    next_since: '2026-12-01T10:00:00.000Z',
  })

  await saveTaskChecksPage(db, {
    checks: [check('a', '2026-12-01T10:00:00.000Z', 2), check('b', '2026-12-03T10:00:00.000Z')],
    next_since: '2026-12-03T10:00:00.000Z',
  })

  expect((await readTaskChecks(db)).map((row) => row.id)).toEqual(['a', 'b'])
  expect((await readTaskChecksState(db)).since).toBe('2026-12-03T10:00:00.000Z')
})

test('an empty page still moves the cursor', async () => {
  await saveTaskChecksPage(db, { checks: [], next_since: '2026-12-10T08:00:00.000Z' })

  expect(await readTaskChecks(db)).toEqual([])
  expect((await readTaskChecksState(db)).since).toBe('2026-12-10T08:00:00.000Z')
})

test('remembers when the cache was last brought up to date', async () => {
  await markTaskChecksFetched(db, '2026-12-10T09:00:00.000Z')

  expect(await readTaskChecksState(db)).toMatchObject({ since: null, fetchedAt: '2026-12-10T09:00:00.000Z' })
})

test('ignores a cursor that is not text', async () => {
  await db.sync_state.put({ key: 'stats.task_checks_since', value: 12 })

  expect((await readTaskChecksState(db)).since).toBeNull()
})

test('prunes the entries written before the cutoff and keeps the others', async () => {
  await saveTaskChecksPage(db, {
    checks: [
      check('old', '2025-11-01T10:00:00.000Z'),
      check('edge', '2025-12-04T00:00:00.000Z'),
      check('recent', '2026-12-01T10:00:00.000Z'),
    ],
    next_since: '2026-12-01T10:00:00.000Z',
  })

  const removed = await pruneTaskChecks(db, '2025-12-04T00:00:00.000Z')

  expect(removed).toBe(1)
  expect((await readTaskChecks(db)).map((row) => row.id).sort()).toEqual(['edge', 'recent'])
})

test('never writes to the outbox', async () => {
  await saveTaskChecksPage(db, {
    checks: [check('a', '2026-12-01T10:00:00.000Z')],
    next_since: '2026-12-01T10:00:00.000Z',
  })

  expect(await db.outbox.count()).toBe(0)
})

test('a rebuild drops the entries gone, keeps the others and is dated', async () => {
  const [kept, gone] = [check('kept', '2026-12-01T10:00:00.000Z'), check('gone', '2026-12-02T10:00:00.000Z')]
  await saveTaskChecksPage(db, { checks: [kept, gone], next_since: gone.at })

  await finishTaskChecksRebuild(db, { at: '2026-12-10T09:00:00.000Z', gone: ['gone'] })

  expect(await readTaskChecks(db)).toEqual([kept])
  expect(await readTaskChecksState(db)).toEqual({
    since: gone.at,
    fetchedAt: null,
    rebuiltAt: '2026-12-10T09:00:00.000Z',
  })
})
