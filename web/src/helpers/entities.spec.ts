import { expect, test } from 'vitest'
import { buildNote, buildNotebook, buildTag, buildTemplate, touch } from './entities'

const context = { userId: 'u1', id: 'n1', now: '2026-12-08T10:00:00.000Z' }

test('builds a never-synced notebook with trimmed name', () => {
  const notebook = buildNotebook(context, { name: '  Work ', parentId: null, position: 1 })
  expect(notebook).toMatchObject({
    id: 'n1',
    user_id: 'u1',
    name: 'Work',
    revision: 0,
    sync_seq: 0,
    is_default: false,
    icon: null,
  })
})

test('builds a note with defaults', () => {
  expect(buildNote(context, { notebookId: 'b1' })).toMatchObject({
    title: '',
    body: '',
    status: 'none',
    pinned: false,
    trashed_at: null,
    agent_unread: false,
    notebook_id: 'b1',
  })
})

test('builds a tag', () => {
  expect(buildTag(context, ' idea ', 'mint')).toMatchObject({ name: 'idea', color: 'mint' })
})

test('touch updates fields and timestamp but never identity', () => {
  const note = buildNote(context, { notebookId: 'b1' })
  const changed = touch(note, { title: 'Hi', id: 'other', user_id: 'other' }, '2026-12-09T00:00:00.000Z')
  expect(changed).toMatchObject({
    id: 'n1',
    user_id: 'u1',
    title: 'Hi',
    updated_at: '2026-12-09T00:00:00.000Z',
  })
})

test('builds a never-synced template with a trimmed title', () => {
  expect(buildTemplate(context, { title: '  Meeting ', body: '# Agenda' })).toMatchObject({
    id: 'n1',
    user_id: 'u1',
    title: 'Meeting',
    body: '# Agenda',
    revision: 0,
    deleted_at: null,
  })
  expect(buildTemplate(context, { title: 'Empty' }).body).toBe('')
})
