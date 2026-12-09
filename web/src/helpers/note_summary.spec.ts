import { expect, test } from 'vitest'
import { buildNote } from './entities'
import { noteSummary } from './note_summary'

const context = { userId: 'u1', id: 'n1', now: '2026-01-15T10:00:00.000Z' }

test('keeps every field but the body, and adds the excerpt', () => {
  const note = {
    ...buildNote(context, { notebookId: 'nb', title: 'Plan', body: '## Steps\nFirst' }),
    pinned: true,
  }

  const summary = noteSummary(note)

  const fields = Object.fromEntries(Object.entries(note).filter(([key]) => key !== 'body'))
  expect(summary).not.toHaveProperty('body')
  expect(summary).toEqual({ ...fields, excerpt: 'Steps' })
})

test('gives an empty excerpt for an empty body', () => {
  expect(noteSummary(buildNote(context, { notebookId: 'nb' })).excerpt).toBe('')
})
