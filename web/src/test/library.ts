import { createPinia, setActivePinia } from 'pinia'
import { vi } from 'vitest'
import type { Note } from '@calepin/shared'
import { freshTestDatabase, TEST_USER_ID } from '@/db/test_database'
import { useLocalDatabase } from '@/db/session'
import { useLibraryStore } from '@/stores/library'

/**
 * Fresh Pinia + empty fake IndexedDB, with the library started for the test user.
 */
export async function startTestLibrary() {
  localStorage.clear()
  setActivePinia(createPinia())
  await freshTestDatabase()
  const library = useLibraryStore()
  await library.start(TEST_USER_ID)
  return library
}

/**
 * Waits until live queries reflect the last write.
 */
export async function eventually(assertion: () => void | Promise<void>): Promise<void> {
  await vi.waitFor(assertion, { timeout: 2000, interval: 10 })
}

/**
 * A note as stored, body included (the live list holds summaries only).
 */
export function storedNote(id: string): Promise<Note | undefined> {
  return useLocalDatabase().notes.get(id)
}
