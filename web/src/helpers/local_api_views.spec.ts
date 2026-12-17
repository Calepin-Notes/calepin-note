import { expect, test } from 'vitest'
import { buildNotebook, buildTemplate } from './entities'
import { noteFixture, tagFixture } from '@/test/components'
import type { LocalAttachment } from '@/db/database'
import {
  attachmentFileView,
  attachmentView,
  noteHitView,
  noteView,
  noteWriteView,
  notebookView,
  tagView,
  templateView,
} from './local_api_views'

const context = { userId: 'user-1', id: 'nb-1', now: '2026-01-15T10:00:00.000Z' }

test('a notebook shows its parent and whether it is the default one, never its owner', () => {
  const notebook = buildNotebook(context, { name: 'Work', parentId: 'nb-0', position: 1, isDefault: true })

  expect(notebookView(notebook)).toEqual({ id: 'nb-1', name: 'Work', parent_id: 'nb-0', is_default: true })
})

test('a tag shows its name and color', () => {
  expect(tagView(tagFixture())).toEqual({ id: 'tag-1', name: 'idea', color: 'mint' })
})

test('a template shows the instructions written for agents', () => {
  const template = buildTemplate(context, { title: 'Daily', body: '<!-- agent: Summarize -->\nBody' })

  expect(templateView(template)).toEqual({ id: 'nb-1', title: 'Daily', agent_instructions: ['Summarize'] })
})

test('a search result carries an excerpt of the body, not the body', () => {
  const note = noteFixture({ title: 'T', body: `${'word '.repeat(60)}`, revision: 3 })

  const view = noteHitView(note, ['idea'])

  expect(view).toMatchObject({ id: 'note-1', title: 'T', tags: ['idea'], revision: 3, notebook_id: 'nb-1' })
  expect(view.excerpt.endsWith('…')).toBe(true)
  expect(view).not.toHaveProperty('body')
  expect(view).not.toHaveProperty('user_id')
})

test('a whole note names its notebook and leaves sync fields out', () => {
  const note = noteFixture({ title: 'T', body: 'B', status: 'active', revision: 2 })

  expect(noteView(note, 'Work', ['a'])).toEqual({
    id: 'note-1',
    title: 'T',
    body: 'B',
    status: 'active',
    pinned: false,
    notebook: { id: 'nb-1', name: 'Work' },
    tags: ['a'],
    revision: 2,
    created_at: note.created_at,
    updated_at: note.updated_at,
    trashed_at: null,
  })
})

test('a write answer says whether the note is in the trash', () => {
  const note = noteFixture({ trashed_at: '2026-01-16T10:00:00.000Z' })

  expect(noteWriteView(note)).toEqual({
    id: 'note-1',
    title: '',
    status: 'none',
    notebook_id: 'nb-1',
    revision: 0,
    trashed: true,
  })
})

const attachment: LocalAttachment = {
  id: 'att-1',
  user_id: 'user-1',
  revision: 1,
  sync_seq: 4,
  created_at: context.now,
  updated_at: context.now,
  deleted_at: null,
  note_id: 'note-1',
  filename: 'chart.webp',
  mime_type: 'image/webp',
  size_bytes: 10,
  sha256: 'ab'.repeat(32),
  upload_state: 'pending',
}

test('an attachment shows its metadata, never its owner, sync fields nor upload state', () => {
  expect(attachmentView(attachment)).toEqual({
    id: 'att-1',
    note_id: 'note-1',
    filename: 'chart.webp',
    mime_type: 'image/webp',
    size_bytes: 10,
    sha256: 'ab'.repeat(32),
  })
})

test('a read attachment carries its file as base64 next to its metadata', () => {
  expect(attachmentFileView(attachment, 'QUJD')).toEqual({ ...attachmentView(attachment), data: 'QUJD' })
})
