import 'fake-indexeddb/auto'
import { closeLocalDatabase, deleteLocalDatabase, openLocalDatabase } from './session'
import type { LocalDatabase } from './database'

export const TEST_USER_ID = '0190c0de-0000-7000-8000-000000000001'

/**
 * Fresh in-memory database for a test (fake-indexeddb).
 */
export async function freshTestDatabase(userId = TEST_USER_ID): Promise<LocalDatabase> {
  await deleteLocalDatabase(userId)
  return openLocalDatabase(userId)
}

export function closeTestDatabase(): void {
  closeLocalDatabase()
}
