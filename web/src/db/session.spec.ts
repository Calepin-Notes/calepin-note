import { afterEach, expect, test } from 'vitest'
import { buildNotebook } from '@/helpers/entities'
import { closeTestDatabase, freshTestDatabase, TEST_USER_ID, upgradeDatabase } from './test_database'
import {
  closeLocalDatabase,
  deleteLocalDatabase,
  LocalDatabaseOutdatedError,
  openLocalDatabase,
  useLocalDatabase,
} from './session'

const OTHER_USER_ID = '0190c0de-0000-7000-8000-000000000002'

afterEach(closeTestDatabase)

test('reuses the open database of the same user', async () => {
  const first = await freshTestDatabase()

  expect(await openLocalDatabase(TEST_USER_ID)).toBe(first)
  expect(useLocalDatabase()).toBe(first)
})

test('closes the previous database when another user signs in', async () => {
  const first = await freshTestDatabase()

  const second = await openLocalDatabase(OTHER_USER_ID)

  expect(second).not.toBe(first)
  expect(first.isOpen()).toBe(false)
  expect(useLocalDatabase()).toBe(second)
  await deleteLocalDatabase(OTHER_USER_ID)
})

test('throws when no database is open', () => {
  closeLocalDatabase()

  expect(() => useLocalDatabase()).toThrow('Local database is not open')
})

test('wipes the data of a user and closes their open database', async () => {
  const db = await freshTestDatabase()
  const context = { userId: TEST_USER_ID, id: 'nb', now: '2026-01-01T00:00:00.000Z' }
  await db.notebooks.put(buildNotebook(context, { name: 'Inbox', parentId: null, position: 1 }))

  await deleteLocalDatabase(TEST_USER_ID)

  expect(() => useLocalDatabase()).toThrow()
  const reopened = await openLocalDatabase(TEST_USER_ID)
  expect(await reopened.notebooks.count()).toBe(0)
})

test('refuses a database upgraded by a newer version of the app, and leaves it as it is', async () => {
  const name = (await freshTestDatabase()).name
  closeLocalDatabase()
  const newer = await upgradeDatabase(name)
  newer.close()

  await expect(openLocalDatabase(TEST_USER_ID)).rejects.toBeInstanceOf(LocalDatabaseOutdatedError)

  expect(() => useLocalDatabase()).toThrow('Local database is not open')
})
