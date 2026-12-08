import { beforeEach, expect, test, vi } from 'vitest'
import {
  PERSIST_REQUESTED_KEY,
  readPersistence,
  readStorageUsage,
  requestPersistence,
  requestPersistenceOnce,
  storageManager,
  type StorageManagerLike,
} from './storage_persistence'

function fakeStorage(persisted: boolean, grants = true) {
  return {
    persisted: vi.fn(() => Promise.resolve(persisted)),
    persist: vi.fn(() => Promise.resolve(grants)),
    estimate: vi.fn(() => Promise.resolve({ usage: 1_500_000, quota: 2_000_000_000 })),
  } satisfies StorageManagerLike
}

beforeEach(() => localStorage.clear())

test('reads the storage manager of the navigator, or nothing without one', () => {
  const storage = fakeStorage(true)

  expect(storageManager({ storage } as unknown as Navigator)).toBe(storage)
  expect(storageManager({} as Navigator)).toBeUndefined()
  expect(storageManager(undefined)).toBeUndefined()
})

test('reads granted, denied or unsupported persistence', async () => {
  expect(await readPersistence(fakeStorage(true))).toBe('granted')
  expect(await readPersistence(fakeStorage(false))).toBe('denied')
  expect(await readPersistence(undefined)).toBe('unsupported')
  expect(await readPersistence({})).toBe('unsupported')
})

test('treats a failing persisted() as unsupported', async () => {
  const storage = { persisted: () => Promise.reject(new Error('blocked')) }

  expect(await readPersistence(storage)).toBe('unsupported')
})

test('requests persistence and reports the answer', async () => {
  expect(await requestPersistence(fakeStorage(false, true))).toBe('granted')
  expect(await requestPersistence(fakeStorage(false, false))).toBe('denied')
  expect(await requestPersistence({ persist: () => Promise.reject(new Error('no')) })).toBe('denied')
  expect(await requestPersistence(undefined)).toBe('unsupported')
})

test('requests persistence on the first launch and remembers it', async () => {
  const storage = fakeStorage(false, true)

  const state = await requestPersistenceOnce(storage, localStorage)

  expect(state).toBe('granted')
  expect(storage.persist).toHaveBeenCalledOnce()
  expect(localStorage.getItem(PERSIST_REQUESTED_KEY)).not.toBeNull()
})

test('does not ask again once asked, and reports the current state', async () => {
  localStorage.setItem(PERSIST_REQUESTED_KEY, '1')
  const storage = fakeStorage(false)

  const state = await requestPersistenceOnce(storage, localStorage)

  expect(state).toBe('denied')
  expect(storage.persist).not.toHaveBeenCalled()
})

test('does not ask when the storage is already persistent or the API is missing', async () => {
  const storage = fakeStorage(true)

  expect(await requestPersistenceOnce(storage, localStorage)).toBe('granted')
  expect(await requestPersistenceOnce(undefined, localStorage)).toBe('unsupported')
  expect(storage.persist).not.toHaveBeenCalled()
  expect(localStorage.getItem(PERSIST_REQUESTED_KEY)).toBeNull()
})

test('reads the storage usage and quota, or null when unknown', async () => {
  expect(await readStorageUsage(fakeStorage(true))).toEqual({ usage: 1_500_000, quota: 2_000_000_000 })
  expect(await readStorageUsage(undefined)).toBeNull()
  expect(await readStorageUsage({ estimate: () => Promise.resolve({}) })).toBeNull()
  expect(await readStorageUsage({ estimate: () => Promise.reject(new Error('no')) })).toBeNull()
})
