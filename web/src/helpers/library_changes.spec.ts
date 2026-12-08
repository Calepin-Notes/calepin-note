import { expect, test } from 'vitest'
import { buildNote, buildNoteTag, buildNotebook, buildTag } from './entities'
import {
  deleteNotesForever,
  removeNotebook,
  removeTag,
  restoreNotes,
  setDefaultNotebook,
  trashNotes,
} from './library_changes'

const then = '2026-01-01T00:00:00.000Z'
const now = '2026-02-01T00:00:00.000Z'
const ctx = (id: string) => ({ userId: 'u', id, now: then })

const inbox = buildNotebook(ctx('inbox'), { name: 'Inbox', parentId: null, position: 1, isDefault: true })
const work = buildNotebook(ctx('work'), { name: 'Work', parentId: null, position: 2 })
const sub = buildNotebook(ctx('sub'), { name: 'Sub', parentId: 'work', position: 1 })
const notebooks = [inbox, work, sub]
const noteA = buildNote(ctx('a'), { notebookId: 'sub' })
const noteB = buildNote(ctx('b'), { notebookId: 'inbox' })

test('trashes notes and skips those already trashed', () => {
  const trashed = trashNotes([noteA, { ...noteB, trashed_at: then }], now)
  expect(trashed).toHaveLength(1)
  expect(trashed[0]).toMatchObject({ id: 'a', trashed_at: now, updated_at: now })
})

test('restores notes into their notebook or the default one', () => {
  const restored = restoreNotes(
    [
      { ...noteA, trashed_at: then },
      { ...noteB, trashed_at: then },
    ],
    new Set(['work']),
    'inbox',
    now
  )
  expect(restored.map((note) => [note.id, note.notebook_id, note.trashed_at])).toEqual([
    ['a', 'inbox', null],
    ['b', 'inbox', null],
  ])
})

test('deletes notes forever with their tag links', () => {
  const link = buildNoteTag(ctx('l1'), 'a', 't')
  const other = buildNoteTag(ctx('l2'), 'b', 't')
  const removal = deleteNotesForever([{ ...noteA, trashed_at: then }], [link, other], now)
  expect(removal.notes[0]?.deleted_at).toBe(now)
  expect(removal.noteTags.map((l) => l.id)).toEqual(['l1'])
})

test('never deletes forever a note that is not in the trash', () => {
  const link = buildNoteTag(ctx('l1'), 'a', 't')
  expect(deleteNotesForever([noteA], [link], now)).toEqual({ notes: [], noteTags: [] })
})

test('removes a notebook with its subnotebooks and trashes their notes', () => {
  const removal = removeNotebook(notebooks, [noteA, noteB], 'work', now)
  expect(removal.notebooks.map((n) => [n.id, n.deleted_at])).toEqual([
    ['work', now],
    ['sub', now],
  ])
  expect(removal.notes.map((n) => [n.id, n.trashed_at])).toEqual([['a', now]])
})

test('never removes the default notebook', () => {
  expect(removeNotebook(notebooks, [noteB], 'inbox', now)).toEqual({ notebooks: [], notes: [] })
})

test('removes a tag and its links', () => {
  const tag = buildTag(ctx('t'), 'idea', 'sun')
  const removal = removeTag(tag, [buildNoteTag(ctx('l1'), 'a', 't'), buildNoteTag(ctx('l2'), 'a', 'x')], now)
  expect(removal.tag.deleted_at).toBe(now)
  expect(removal.noteTags.map((l) => l.id)).toEqual(['l1'])
})

test('switches the default notebook, touching only what changes', () => {
  const changed = setDefaultNotebook(notebooks, 'work', now)
  expect(changed.map((n) => [n.id, n.is_default])).toEqual([
    ['inbox', false],
    ['work', true],
  ])
})

test('skips restoring notes that are no longer in the trash', () => {
  const restored = restoreNotes(
    [noteA, { ...noteB, trashed_at: then }],
    new Set(['sub', 'inbox']),
    'inbox',
    now
  )

  expect(restored.map((note) => note.id)).toEqual(['b'])
})

test('keeps the current default when the new one is gone', () => {
  expect(setDefaultNotebook(notebooks, 'deleted', now)).toEqual([])
})
