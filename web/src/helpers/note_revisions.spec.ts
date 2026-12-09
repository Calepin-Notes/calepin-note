import { expect, test, vi } from 'vitest'
import type { NoteRevision, NoteRevisionSummary } from '@calepin/shared'
import { ApiError } from '@/api/errors'
import {
  RestoreBlockedError,
  historyProblemOf,
  isOwnRevision,
  matchesNote,
  maxDefaultFetches,
  pickDefaultRevision,
  restoreBlock,
  restoreProblemOf,
  summaryMatchesNote,
  undoTargetOf,
} from './note_revisions'

function revision(id: string, body: string, author = 'user'): NoteRevision {
  const author_kind = author === 'user' ? 'user' : 'token'
  return {
    id,
    note_id: 'n',
    revision: 1,
    title: 'T',
    body,
    author,
    author_kind,
    created_at: '2026-12-08T10:00:00.000Z',
  }
}

function summary(id: string, body: string): NoteRevisionSummary {
  const { title, author, author_kind, created_at } = revision(id, body)
  return {
    id,
    note_id: 'n',
    revision: 1,
    title,
    author,
    author_kind,
    created_at,
    body_length: [...body].length,
  }
}

test('classifies history errors', () => {
  expect(historyProblemOf(new ApiError(0, 'E_NETWORK'))).toBe('offline')
  expect(historyProblemOf(new ApiError(404, 'E_NOTE_NOT_FOUND'))).toBe('notOnServer')
  expect(historyProblemOf(new ApiError(500, 'E_UNKNOWN'))).toBe('error')
  expect(historyProblemOf(new Error('boom'))).toBe('error')
})

test('tells own revisions from token ones', () => {
  expect(isOwnRevision(revision('a', ''))).toBe(true)
  expect(isOwnRevision(revision('a', '', 'Claude laptop'))).toBe(false)
})

test('a token named « user » is still an agent (#12)', () => {
  expect(isOwnRevision({ author: 'user', author_kind: 'token' })).toBe(false)
})

test('a revision without author kind is told by its author name', () => {
  expect(isOwnRevision({ author: 'user' })).toBe(true)
  expect(isOwnRevision({ author: 'Claude laptop' })).toBe(false)
})

test('compares a revision with the note', () => {
  expect(matchesNote({ title: 'T', body: 'x' }, { title: 'T', body: 'x' })).toBe(true)
  expect(matchesNote({ title: 'T', body: 'x' }, { title: 'U', body: 'x' })).toBe(false)
})

test('compares a revision summary with the note by title and body length', () => {
  expect(summaryMatchesNote({ title: 'T', body_length: 2 }, { title: 'T', body: 'é😀' })).toBe(true)
  expect(summaryMatchesNote({ title: 'T', body_length: 3 }, { title: 'T', body: 'é😀' })).toBe(false)
  expect(summaryMatchesNote({ title: 'U', body_length: 2 }, { title: 'T', body: 'é😀' })).toBe(false)
})

/** Fetches full revisions from a list, like the API. */
function fetcherOf(revisions: NoteRevision[]) {
  return vi.fn(async (id: string) => {
    const found = revisions.find((item) => item.id === id)
    if (!found) throw new ApiError(404, 'E_NOTE_REVISION_NOT_FOUND')
    return found
  })
}

test('selects the newest revision that differs from the note, fetching only look-alikes', async () => {
  const full = [revision('3', 'now'), revision('2', 'before'), revision('1', '')]
  const fetch = fetcherOf(full)

  const selected = await pickDefaultRevision(
    full.map((item) => summary(item.id, item.body)),
    { title: 'T', body: 'now' },
    fetch
  )

  expect(selected).toBe('2')
  expect(fetch.mock.calls).toEqual([['3']])
})

test('compares the actual body: same title and length, other text is a different revision', async () => {
  const full = [revision('2', 'abc'), revision('1', 'xyz')]

  const selected = await pickDefaultRevision(
    full.map((item) => summary(item.id, item.body)),
    { title: 'T', body: 'xyz' },
    fetcherOf(full)
  )

  expect(selected).toBe('2')
})

test('selects a revision whose body cannot be fetched', async () => {
  const selected = await pickDefaultRevision(
    [summary('2', 'now')],
    { title: 'T', body: 'now' },
    fetcherOf([])
  )

  expect(selected).toBe('2')
})

test('selects the newest revision when all match, and nothing without revisions', async () => {
  const full = [revision('2', 'now'), revision('1', 'now')]

  expect(
    await pickDefaultRevision(
      full.map((item) => summary(item.id, 'now')),
      { title: 'T', body: 'now' },
      fetcherOf(full)
    )
  ).toBe('2')
  expect(await pickDefaultRevision([], { title: 'T', body: '' }, fetcherOf([]))).toBeNull()
})

test('fetches a bounded number of bodies', async () => {
  const full = Array.from({ length: 10 }, (_, index) => revision(String(10 - index), 'same'))
  const fetch = fetcherOf(full)

  await pickDefaultRevision(
    full.map((item) => summary(item.id, 'same')),
    { title: 'T', body: 'same' },
    fetch
  )

  expect(fetch).toHaveBeenCalledTimes(maxDefaultFetches)
})

test('allows a restore only after a synced cycle leaving nothing to push for the note', () => {
  expect(restoreBlock('synced', null, 0)).toBeNull()
  expect(restoreBlock('synced', null, 1)?.problem).toBe('busy')
  expect(restoreBlock('busy', null, 0)?.problem).toBe('busy')
  expect(restoreBlock('failed', 'server', 0)?.problem).toBe('busy')
  expect(restoreBlock('failed', 'offline', 0)?.problem).toBe('network')
  expect(restoreBlock(null, null, 0)?.problem).toBe('busy')
})

test('classifies restore failures', () => {
  expect(restoreProblemOf(new RestoreBlockedError('busy'))).toBe('busy')
  expect(restoreProblemOf(new ApiError(0, 'E_NETWORK'))).toBe('network')
  expect(restoreProblemOf(new ApiError(404, 'E_NOTE_REVISION_NOT_FOUND'))).toBe('notFound')
  expect(restoreProblemOf(new ApiError(500, 'E_UNKNOWN'))).toBe('error')
  expect(restoreProblemOf(new Error('boom'))).toBe('error')
})

test('undoes a restore with the newest revision before it', () => {
  const revisions = [revision('3', 'now'), revision('2', 'before')]

  expect(undoTargetOf(revisions, '2')).toBe('3')
  expect(undoTargetOf(revisions, '3')).toBeNull()
  expect(undoTargetOf([], '3')).toBeNull()
})
