import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { AgentActivity } from '@calepin/shared'
import { connectRealtime } from '@/api/realtime'
import { syncClientId } from '@/api/sync'
import { useLocalDatabase } from '@/db/session'
import { TEST_USER_ID } from '@/db/test_database'
import { eventually, startTestLibrary } from '@/test/library'
import { useAgentsStore } from './agents'
import { useAuthStore } from './auth'
import { useLibraryStore } from './library'
import { useNavigationStore } from './navigation'
import { useNotebooksStore } from './notebooks'
import { useNotesStore } from './notes'
import { useSyncStore } from './sync'

vi.mock('@/api/realtime', () => ({ connectRealtime: vi.fn(() => ({ close: vi.fn() })) }))

let inboxId: string

beforeEach(async () => {
  vi.mocked(connectRealtime).mockClear()
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  await notebooks.ensureDefault('Inbox')
  await eventually(() => expect(notebooks.defaultNotebook).not.toBeNull())
  inboxId = notebooks.defaultNotebook?.id ?? ''
})
afterEach(async () => {
  useAgentsStore().stop()
  await useLibraryStore().stop()
})

function activity(id: string, noteId: string | null, createdAt = new Date().toISOString()): AgentActivity {
  return {
    id,
    user_id: TEST_USER_ID,
    sync_seq: 1,
    token_id: 1,
    token_name: 'claude-code',
    tool: 'update_note',
    action: 'write',
    note_id: noteId,
    created_at: createdAt,
  }
}

test('connects the user channel and closes it on stop', () => {
  const agents = useAgentsStore()

  agents.start(TEST_USER_ID)
  const connection = vi.mocked(connectRealtime).mock.results[0]?.value as { close: () => void }
  agents.stop()

  expect(connectRealtime).toHaveBeenCalledWith(TEST_USER_ID, expect.any(Function), expect.any(Function))
  expect(connection.close).toHaveBeenCalled()
})

test('makes a note blink on a signal and asks the sync to pull', () => {
  const agents = useAgentsStore()
  const serverChanged = vi.spyOn(useSyncStore(), 'serverChanged')

  agents.receive({ type: 'agent_activity', action: 'read', note_id: 'n1', token_name: 'claude-code' })

  expect(agents.isBlinking('n1')).toBe(true)
  expect(serverChanged).toHaveBeenCalled()
})

test('reads the theme of the account again when another device changed it, without a pull', () => {
  const agents = useAgentsStore()
  const refreshAccount = vi.spyOn(useAuthStore(), 'refreshAccount').mockResolvedValue()
  const serverChanged = vi.spyOn(useSyncStore(), 'serverChanged')

  agents.receive({ type: 'account_changed', origin: syncClientId })
  expect(refreshAccount).not.toHaveBeenCalled()

  agents.receive({ type: 'account_changed' })
  expect(refreshAccount).toHaveBeenCalledTimes(1)
  expect(serverChanged).not.toHaveBeenCalled()
})

test('reads it again when the channel comes back: a signal may have been missed', () => {
  const refreshAccount = vi.spyOn(useAuthStore(), 'refreshAccount').mockResolvedValue()
  useAgentsStore().start(TEST_USER_ID)

  vi.mocked(connectRealtime).mock.calls[0]?.[2]?.()

  expect(refreshAccount).toHaveBeenCalledTimes(1)
})

test('stops blinking after the blink duration', () => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  const agents = useAgentsStore()
  agents.start(TEST_USER_ID)

  agents.receive({ type: 'agent_activity', action: 'write', note_id: 'n1', token_name: 'x' })
  vi.advanceTimersByTime(3500)

  expect(agents.isBlinking('n1')).toBe(false)
  vi.useRealTimers()
})

test('only pulls on a change signal', () => {
  const agents = useAgentsStore()
  const serverChanged = vi.spyOn(useSyncStore(), 'serverChanged')

  agents.receive({ type: 'changed' })

  expect(serverChanged).toHaveBeenCalled()
  expect(agents.blinking.size).toBe(0)
})

test('ignores the changed signal caused by its own push', () => {
  const agents = useAgentsStore()
  const serverChanged = vi.spyOn(useSyncStore(), 'serverChanged')

  agents.receive({ type: 'changed', origin: syncClientId })

  expect(serverChanged).not.toHaveBeenCalled()
})

test('blinks for fresh pulled activity, not for old rows', async () => {
  const agents = useAgentsStore()
  agents.start(TEST_USER_ID)

  await useLocalDatabase().agent_activity.bulkPut([
    activity('fresh', 'n2'),
    activity('old', 'n3', '2026-01-01T00:00:00.000Z'),
  ])

  await eventually(() => expect(agents.isBlinking('n2')).toBe(true))
  expect(agents.isBlinking('n3')).toBe(false)
})

test('lists connected agents and recent activity with note titles', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId, { title: 'Plan' })
  const agents = useAgentsStore()

  await useLocalDatabase().agent_activity.put(activity('a1', note.id))

  await eventually(() => expect(agents.connected.map((agent) => agent.name)).toEqual(['claude-code']))
  expect(agents.recentActivity[0]).toMatchObject({ noteId: note.id, noteTitle: 'Plan', action: 'write' })
})

test('opening a note written by an agent marks it as read', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  await useLocalDatabase().notes.update(note.id, { agent_unread: true })
  await eventually(() => expect(notes.byId.get(note.id)?.agent_unread).toBe(true))
  useAgentsStore()

  useNavigationStore().openNoteId = note.id

  await eventually(() => expect(notes.byId.get(note.id)?.agent_unread).toBe(false))
})

test('remembers which agents signalled a call, until the channel closes', () => {
  const agents = useAgentsStore()
  agents.start(TEST_USER_ID)

  agents.receive({ type: 'agent_activity', action: 'read', note_id: null, token_name: 'first agent' })

  expect([...agents.signalledAgents]).toEqual(['first agent'])
  expect(agents.blinking.size).toBe(0)

  agents.stop()

  expect(agents.signalledAgents.size).toBe(0)
})

test('forgets the signals of one token name only', () => {
  const agents = useAgentsStore()
  agents.start(TEST_USER_ID)
  agents.receive({ type: 'agent_activity', action: 'read', note_id: null, token_name: 'first agent' })
  agents.receive({ type: 'agent_activity', action: 'read', note_id: null, token_name: 'second agent' })

  agents.forgetSignal('first agent')

  expect([...agents.signalledAgents]).toEqual(['second agent'])
})
