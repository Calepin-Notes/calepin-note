import { expect, test } from 'vitest'
import { entityFieldLimits, noteMarkdown } from '@calepin/shared'
import { importedNote, markdownDraft } from './import_note'

const now = '2026-12-10T12:00:00.000Z'

test('fills the defaults of a bare file', () => {
  const note = importedNote({ path: 'Work/roadmap.md', folders: ['Work'], body: 'Plan' }, now)

  expect(note).toEqual({
    path: 'Work/roadmap.md',
    notebook: ['Work'],
    title: 'roadmap',
    body: 'Plan',
    tags: [],
    status: 'none',
    pinned: false,
    created_at: now,
    updated_at: now,
    images: 0,
    inlineImages: [],
    truncated: false,
  })
})

test('puts the title on one line and removes NUL characters', () => {
  const note = importedNote({ path: 'a.md', folders: [], title: ' Two\nlines\0 ', body: 'x\0y' }, now)

  expect(note.title).toBe('Two lines')
  expect(note.body).toBe('xy')
})

test('prefers the notebook named by the file over its folders', () => {
  const note = importedNote({ path: 'a/b.md', folders: ['a'], notebook: ['Home', 'Errands'], body: '' }, now)

  expect(note.notebook).toEqual(['Home', 'Errands'])
})

test('flags a body longer than a note can hold', () => {
  const body = 'x'.repeat(entityFieldLimits.body + 1)

  expect(importedNote({ path: 'big.md', folders: [], body }, now).truncated).toBe(true)
})

test('reads back a note exported by the app', () => {
  const text = noteMarkdown(
    {
      id: '0193a000-0000-7000-8000-000000000001',
      title: 'Groceries',
      notebook: ['Home'],
      tags: ['food'],
      status: 'active',
      pinned: true,
      created_at: '2026-12-01T10:00:00.000Z',
      updated_at: '2026-12-02T11:30:00.000Z',
    },
    '# Groceries\n\n- milk\n'
  )

  const note = importedNote(markdownDraft({ path: 'Home/Groceries.md', folders: ['Home'], text }), now)

  expect(note).toMatchObject({
    title: 'Groceries',
    body: '# Groceries\n\n- milk\n',
    notebook: ['Home'],
    tags: ['food'],
    status: 'active',
    pinned: true,
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-02T11:30:00.000Z',
  })
})

test('takes the leading heading as the title of a file without front matter', () => {
  const draft = markdownDraft({ path: 'notes/x.md', folders: ['notes'], text: '# Trip plan\n\nPack bags' })

  expect(draft).toMatchObject({ title: 'Trip plan', body: 'Pack bags' })
})

test('leaves the title to the file name without heading', () => {
  const draft = markdownDraft({ path: 'x.md', folders: [], text: 'Just text', fileModified: 5 })

  expect(draft.title).toBeUndefined()
  expect(draft).toMatchObject({ body: 'Just text', fileModified: 5 })
})

test('removes and counts local images', () => {
  const draft = markdownDraft({ path: 'x.md', folders: [], text: 'A ![p](p.png) B' })

  expect(draft).toMatchObject({ body: 'A <!-- image: p.png alt="p" --> B', images: 1, inlineImages: [] })
})
