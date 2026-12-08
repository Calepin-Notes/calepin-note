import { expect, test } from 'vitest'
import type { NoteRevision, NoteRevisionSummary } from '@calepin/shared'
import { ApiError } from '@/api/errors'
import {
  defaultRevisionId,
  historyProblemOf,
  isOwnRevision,
  matchesNote,
  summaryMatchesNote,
  undoTargetOf,
} from './note_revisions'

function revision(id: string, body: string, author = 'user'): NoteRevision {
  return { id, note_id: 'n', revision: 1, title: 'T', body, author, created_at: '2026-12-08T10:00:00.000Z' }
}

function summary(id: string, body: string): NoteRevisionSummary {
  const { title, author, created_at } = revision(id, body)
  return { id, note_id: 'n', revision: 1, title, author, created_at, body_length: [...body].length }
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

test('compares a revision with the note', () => {
  expect(matchesNote({ title: 'T', body: 'x' }, { title: 'T', body: 'x' })).toBe(true)
  expect(matchesNote({ title: 'T', body: 'x' }, { title: 'U', body: 'x' })).toBe(false)
})

test('compares a revision summary with the note by title and body length', () => {
  expect(summaryMatchesNote({ title: 'T', body_length: 2 }, { title: 'T', body: 'é😀' })).toBe(true)
  expect(summaryMatchesNote({ title: 'T', body_length: 3 }, { title: 'T', body: 'é😀' })).toBe(false)
  expect(summaryMatchesNote({ title: 'U', body_length: 2 }, { title: 'T', body: 'é😀' })).toBe(false)
})

test('selects the newest revision that differs from the note', () => {
  const revisions = [summary('3', 'now'), summary('2', 'before'), summary('1', '')]

  expect(defaultRevisionId(revisions, { title: 'T', body: 'now' })).toBe('2')
})

test('selects the newest revision when all match, and nothing without revisions', () => {
  expect(defaultRevisionId([summary('1', 'now')], { title: 'T', body: 'now' })).toBe('1')
  expect(defaultRevisionId([], { title: 'T', body: '' })).toBeNull()
})

test('undoes a restore with the newest revision before it', () => {
  const revisions = [revision('3', 'now'), revision('2', 'before')]

  expect(undoTargetOf(revisions, '2')).toBe('3')
  expect(undoTargetOf(revisions, '3')).toBeNull()
  expect(undoTargetOf([], '3')).toBeNull()
})
