// Loaded first: fake-indexeddb must be installed before Dexie is imported.
import 'fake-indexeddb/auto'
import { afterEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import Dexie from 'dexie'
import { freshTestDatabase, TEST_USER_ID } from '@/db/test_database'
import { localDatabaseName } from '@/helpers/local_database'
import { eventually } from '@/test/library'
import { useLibraryStore } from './library'

const failure = vi.hoisted(() => ({ nextRead: false }))

vi.mock('@/db/session', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/db/session')>()
  return {
    ...original,
    openLocalDatabase: async (userId: string) => {
      const db = await original.openLocalDatabase(userId)
      if (failure.nextRead) {
        failure.nextRead = false
        vi.spyOn(db.note_summaries, 'toArray').mockRejectedValueOnce(new Error('quota exceeded'))
      }
      return db
    },
  }
})

afterEach(() => useLibraryStore().stop())

test('can be started again after its first read failed', async () => {
  setActivePinia(createPinia())
  await freshTestDatabase()
  const library = useLibraryStore()
  failure.nextRead = true

  await expect(library.start(TEST_USER_ID)).rejects.toThrow('quota exceeded')
  expect(library.ready).toBe(false)

  await library.start(TEST_USER_ID)
  expect(library.ready).toBe(true)
})

test('flags the database as failed when another tab deletes it', async () => {
  setActivePinia(createPinia())
  await freshTestDatabase()
  const library = useLibraryStore()
  await library.start(TEST_USER_ID)

  await Dexie.delete(localDatabaseName(TEST_USER_ID))

  await eventually(() => expect(library.failed).toBe(true))
})
