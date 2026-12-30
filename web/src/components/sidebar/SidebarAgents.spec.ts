import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { RouterLinkStub } from '@vue/test-utils'
import type { AgentActivity } from '@calepin/shared'
import { useLocalDatabase } from '@/db/session'
import { TEST_USER_ID } from '@/db/test_database'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { accountUser, signInAccount } from '@/test/account'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { settingsRoute } from '@/helpers/settings_tabs'
import SidebarAgents from './SidebarAgents.vue'

vi.mock('@/api/realtime', () => ({ connectRealtime: () => ({ close: () => undefined }) }))

let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

function activity(id: string, overrides: Partial<AgentActivity> = {}): AgentActivity {
  return {
    id,
    user_id: TEST_USER_ID,
    sync_seq: 1,
    token_id: 1,
    token_name: 'claude-code',
    tool: 'update_note',
    action: 'write',
    note_id: null,
    created_at: new Date().toISOString(),
    ...overrides,
  }
}

test('says that no agent is connected and that nothing happened yet', () => {
  const wrapper = mountWithStores(SidebarAgents)

  expect(wrapper.get('[data-testid="agent-count"]').text()).toBe('No agent connected')
  expect(wrapper.get('[data-testid="agent-no-activity"]').text()).toBe('No activity yet.')
  expect(wrapper.find('[data-testid="agent-list"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="agent-activity"]').exists()).toBe(false)
})

test('counts the connected agents', async () => {
  await useLocalDatabase().agent_activity.bulkPut([
    activity('a1'),
    activity('a2', { token_id: 2, token_name: 'codex' }),
  ])

  const wrapper = mountWithStores(SidebarAgents)

  await eventually(() => expect(wrapper.get('[data-testid="agent-count"]').text()).toBe('2 agents connected'))
})

test('shows the agents and what they did to notes', async () => {
  const note = await useNotesStore().create(inboxId, { title: 'Plan' })
  await useLocalDatabase().agent_activity.bulkPut([
    activity('a1', { note_id: note.id, action: 'read', created_at: '2026-01-01T10:00:00.000Z' }),
    activity('a2', { note_id: note.id, action: 'trash' }),
  ])

  const wrapper = mountWithStores(SidebarAgents)

  await eventually(() => expect(wrapper.find('[data-testid="agent-list"]').exists()).toBe(true))
  expect(wrapper.get('[data-testid="agent-list"]').text()).toContain('claude-code')
  expect(wrapper.get('[data-testid="agent-count"]').text()).toBe('1 agent connected')
  expect(wrapper.find('[data-testid="agent-no-activity"]').exists()).toBe(false)
  const lines = wrapper.findAll('[data-testid="agent-activity"] li').map((line) => line.text())
  expect(lines[0]).toContain('claude-code trashed Plan')
  expect(lines[1]).toContain('claude-code read Plan')
})

test('opens the note of an activity line', async () => {
  const note = await useNotesStore().create(inboxId, { title: 'Plan' })
  await useLocalDatabase().agent_activity.put(activity('a1', { note_id: note.id }))
  const wrapper = mountWithStores(SidebarAgents)
  await eventually(() => expect(wrapper.find('[data-testid="agent-activity"] button').exists()).toBe(true))

  await wrapper.get('[data-testid="agent-activity"] button').trigger('click')

  expect(useNavigationStore().openNoteId).toBe(note.id)
})

test('names a deleted note and does not open it', async () => {
  await useLocalDatabase().agent_activity.put(activity('a1', { note_id: 'gone' }))
  const wrapper = mountWithStores(SidebarAgents)

  await eventually(() => expect(wrapper.text()).toContain('claude-code wrote a deleted note'))
  expect(wrapper.get('[data-testid="agent-activity"] button').attributes('disabled')).toBeDefined()
})

test('shows the last activity of each agent, latest first, connected or not', async () => {
  const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000).toISOString()
  await useLocalDatabase().agent_activity.bulkPut([
    activity('a1', { token_id: 2, token_name: 'codex', created_at: twoHoursAgo }),
    activity('a2'),
  ])

  const wrapper = mountWithStores(SidebarAgents)

  await eventually(() => expect(wrapper.findAll('[data-testid="agent-list"] li')).toHaveLength(2))
  const [latest, older] = wrapper.findAll('[data-testid="agent-list"] li')
  expect(latest?.text()).toContain('claude-code')
  expect(latest?.text()).toContain('connected ·')
  expect(older?.text()).toContain('codex')
  expect(older?.text()).not.toContain('connected')
  expect(older?.get('time').attributes('datetime')).toBe(twoHoursAgo)
  expect(older?.get('time').text()).not.toBe('')
  expect(wrapper.get('[data-testid="agent-count"]').text()).toBe('1 agent connected')
})

test('stays visible with the access cut, and leads to the switch', async () => {
  await signInAccount({ ...accountUser, mcpEnabled: false })
  await useLocalDatabase().agent_activity.put(activity('a1'))

  const wrapper = mountWithStores(SidebarAgents)

  await eventually(() => expect(wrapper.find('[data-testid="agent-list"]').exists()).toBe(true))
  const notice = wrapper.get('[data-testid="agent-access-off"]')
  expect(notice.text()).toContain('MCP access is off')
  expect(notice.getComponent(RouterLinkStub).props('to')).toEqual(settingsRoute('ai'))
  expect(wrapper.find('[data-testid="agent-count"]').exists()).toBe(false)
  expect(wrapper.get('[data-testid="agent-list"]').text()).not.toContain('connected')
})
