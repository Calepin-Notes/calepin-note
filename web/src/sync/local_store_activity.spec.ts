import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, expect, test } from 'vitest'
import type { AgentActivity } from '@calepin/shared'
import { LocalDatabase } from '@/db/database'
import { applyPullPage, readCursor } from './local_store'

const name = 'calepin-activity-test'

afterEach(() => Dexie.delete(name))

function activity(id: string, createdAt: string): AgentActivity {
  return {
    id,
    user_id: 'u',
    sync_seq: 1,
    token_id: 1,
    token_name: 'claude-code',
    tool: 'read_note',
    action: 'read',
    note_id: 'n1',
    created_at: createdAt,
  }
}

test('stores pulled agent activity and moves the cursor', async () => {
  const db = new LocalDatabase(name)
  const recent = activity('a1', new Date().toISOString())

  await applyPullPage(db, {
    changes: [{ entity: 'agent_activity', data: { ...recent } }],
    next_seq: 12,
    has_more: false,
  })

  expect(await db.agent_activity.toArray()).toEqual([recent])
  expect(await readCursor(db)).toBe(12)
  expect(await db.bases.count()).toBe(0)
  db.close()
})

test('drops the activity older than the retention window', async () => {
  const db = new LocalDatabase(name)
  await db.agent_activity.put(activity('old', '2000-01-01T00:00:00.000Z'))

  await applyPullPage(db, { changes: [], next_seq: 1, has_more: false })

  expect(await db.agent_activity.count()).toBe(0)
  db.close()
})
