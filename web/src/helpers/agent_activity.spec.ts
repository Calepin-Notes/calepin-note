import { expect, test } from 'vitest'
import type { AgentActivity } from '@calepin/shared'
import {
  activityEntries,
  blinkingNotes,
  connectedAgents,
  knownAgents,
  notesToBlink,
  isOwnSignal,
  pullsOnSignal,
  tokenWasUsed,
} from './agent_activity'

const now = Date.parse('2026-12-09T12:00:00.000Z')

function row(id: string, overrides: Partial<AgentActivity> = {}): AgentActivity {
  return {
    id,
    user_id: 'u',
    sync_seq: 1,
    token_id: 1,
    token_name: 'claude-code',
    tool: 'read_note',
    action: 'read',
    note_id: 'n1',
    created_at: '2026-12-09T11:59:00.000Z',
    ...overrides,
  }
}

test('lists the agents, latest call first, once each, and those connected now', () => {
  const activity = [
    row('a', { token_name: 'laptop', created_at: '2026-12-09T11:58:00.000Z' }),
    row('b', { token_name: 'claude-code', created_at: '2026-12-09T11:59:30.000Z' }),
    row('c', { token_name: 'laptop', created_at: '2026-12-09T11:59:00.000Z' }),
    row('d', { token_name: 'old bot', created_at: '2026-12-09T10:00:00.000Z' }),
  ]

  const agents = knownAgents(activity)

  expect(agents).toEqual([
    { name: 'claude-code', lastSeenAt: '2026-12-09T11:59:30.000Z' },
    { name: 'laptop', lastSeenAt: '2026-12-09T11:59:00.000Z' },
    { name: 'old bot', lastSeenAt: '2026-12-09T10:00:00.000Z' },
  ])
  expect(connectedAgents(agents, now, 5 * 60_000)).toEqual(agents.slice(0, 2))
})

test('has no agent without activity', () => {
  expect(knownAgents([])).toEqual([])
  expect(connectedAgents([], now, 60_000)).toEqual([])
})

test('builds the panel lines with note titles, newest first, notes only', () => {
  const activity = [
    row('a', { created_at: '2026-12-09T11:00:00.000Z', action: 'write' }),
    row('b', { created_at: '2026-12-09T11:30:00.000Z', note_id: 'gone' }),
    row('c', { created_at: '2026-12-09T11:45:00.000Z', note_id: null, tool: 'list_tags' }),
  ]

  const entries = activityEntries(activity, new Map([['n1', 'Plan']]), 10)

  expect(entries).toEqual([
    {
      id: 'b',
      tokenName: 'claude-code',
      action: 'read',
      noteId: 'gone',
      noteTitle: null,
      createdAt: '2026-12-09T11:30:00.000Z',
    },
    {
      id: 'a',
      tokenName: 'claude-code',
      action: 'write',
      noteId: 'n1',
      noteTitle: 'Plan',
      createdAt: '2026-12-09T11:00:00.000Z',
    },
  ])
})

test('limits the panel lines', () => {
  expect(activityEntries([row('a'), row('b'), row('c')], new Map(), 2)).toHaveLength(2)
})

test('blinks only for new, recent calls on a note', () => {
  const rows = [
    row('seen'),
    row('new', { note_id: 'n2', created_at: '2026-12-09T11:59:59.000Z' }),
    row('old', { note_id: 'n3', created_at: '2026-12-09T10:00:00.000Z' }),
    row('none', { note_id: null, created_at: '2026-12-09T11:59:59.000Z' }),
  ]

  expect(notesToBlink(rows, new Set(['seen']), now, 3000)).toEqual(['n2'])
})

test('keeps blinking until each blink ends', () => {
  const ends = new Map([
    ['n1', now + 1],
    ['n2', now],
  ])

  expect(blinkingNotes(ends, now)).toEqual(new Set(['n1']))
})

test('pullsOnSignal ignores only the changed signal of this tab own push', () => {
  expect(pullsOnSignal({ type: 'changed', origin: 'tab-a' }, 'tab-a')).toBe(false)
  expect(pullsOnSignal({ type: 'changed', origin: 'tab-b' }, 'tab-a')).toBe(true)
  expect(pullsOnSignal({ type: 'changed' }, 'tab-a')).toBe(true)
  expect(
    pullsOnSignal({ type: 'agent_activity', action: 'read', note_id: null, token_name: 'x' }, 'tab-a')
  ).toBe(true)
})

test('a change of the account pulls nothing', () => {
  expect(pullsOnSignal({ type: 'account_changed', origin: 'tab-b' }, 'tab-a')).toBe(false)
})

test('isOwnSignal knows the signals this tab caused', () => {
  expect(isOwnSignal({ type: 'account_changed', origin: 'tab-a' }, 'tab-a')).toBe(true)
  expect(isOwnSignal({ type: 'account_changed', origin: 'tab-b' }, 'tab-a')).toBe(false)
  expect(isOwnSignal({ type: 'account_changed' }, 'tab-a')).toBe(false)
})

test('a token was used once a pulled row or a live signal names it', () => {
  const token = { id: 7, name: 'My first agent' }

  expect(tokenWasUsed([], token, new Set())).toBe(false)
  expect(tokenWasUsed([row('a', { token_id: 1 })], token, new Set(['claude-code']))).toBe(false)
  expect(tokenWasUsed([row('a', { token_id: 7 })], token, new Set())).toBe(true)
  expect(tokenWasUsed([], token, new Set(['My first agent']))).toBe(true)
})
