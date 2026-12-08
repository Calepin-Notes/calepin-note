import { describe, expect, test } from 'vitest'
import type { Note } from '../entities.js'
import {
  detectLineEnding,
  laterTimestamp,
  mergeableNoteFields,
  mergeBody,
  mergeLines,
  mergeNote,
  mergeScalar,
  noteFieldMergers,
  normalizeLineEndings,
  resolveDeletion,
  scalarFieldMerger,
  withLineEnding,
} from './merge.js'

const baseNote: Note = {
  id: '0193a000-0000-7000-8000-000000000001',
  user_id: '0193a000-0000-7000-8000-0000000000aa',
  revision: 3,
  sync_seq: 10,
  created_at: '2026-12-01T10:00:00.000Z',
  updated_at: '2026-12-02T10:00:00.000Z',
  deleted_at: null,
  title: 'Groceries',
  body: 'apples\nbread\ncheese\ndates\neggs\n',
  status: 'active',
  pinned: false,
  notebook_id: '0193a000-0000-7000-8000-0000000000b1',
  trashed_at: null,
  agent_unread: false,
}

function note(overrides: Partial<Note> = {}): Note {
  return { ...baseNote, ...overrides }
}

const lines = (...items: string[]) => items.join('\n')

describe('normalizeLineEndings', () => {
  test('converts CRLF and lone CR to LF', () => {
    expect(normalizeLineEndings('a\r\nb\rc\n')).toBe('a\nb\nc\n')
  })
})

describe('detectLineEnding', () => {
  test('returns CRLF when the text contains one', () => {
    expect(detectLineEnding('a\r\nb')).toBe('\r\n')
  })

  test('returns LF otherwise, including for an empty string', () => {
    expect(detectLineEnding('')).toBe('\n')
  })
})

describe('withLineEnding', () => {
  test('rewrites LF as CRLF', () => {
    expect(withLineEnding('a\nb\n', '\r\n')).toBe('a\r\nb\r\n')
  })

  test('leaves LF text unchanged', () => {
    expect(withLineEnding('a\nb', '\n')).toBe('a\nb')
  })
})

describe('mergeLines', () => {
  const base = lines('one', 'two', 'three', 'four', 'five')

  test('merges edits on distant lines cleanly', () => {
    const local = lines('ONE', 'two', 'three', 'four', 'five')
    const server = lines('one', 'two', 'three', 'four', 'FIVE')

    expect(mergeLines(base, local, server)).toEqual({
      merged: lines('ONE', 'two', 'three', 'four', 'FIVE'),
      clean: true,
    })
  })

  test('reports a conflict when both sides change the same line differently', () => {
    const local = lines('one', 'TWO-local', 'three', 'four', 'five')
    const server = lines('one', 'TWO-server', 'three', 'four', 'five')

    expect(mergeLines(base, local, server)).toEqual({ merged: server, clean: false })
  })

  test('treats edits on adjacent lines as a conflict, as GNU diff3 does', () => {
    const local = lines('one', 'TWO', 'three', 'four', 'five')
    const server = lines('one', 'two', 'THREE', 'four', 'five')

    expect(mergeLines(base, local, server)).toEqual({ merged: server, clean: false })
  })

  test('merges edits separated by one unchanged line', () => {
    const local = lines('one', 'TWO', 'three', 'four', 'five')
    const server = lines('one', 'two', 'three', 'FOUR', 'five')

    expect(mergeLines(base, local, server).merged).toBe(
      lines('one', 'TWO', 'three', 'FOUR', 'five')
    )
  })

  test('accepts the identical change made on both sides', () => {
    const changed = lines('one', 'TWO', 'three', 'four', 'five')

    expect(mergeLines(base, changed, changed)).toEqual({ merged: changed, clean: true })
  })

  test('accepts an identical change on both sides next to a one-sided distant edit', () => {
    const local = lines('one', 'TWO', 'three', 'four', 'five')
    const server = lines('one', 'TWO', 'three', 'four', 'FIVE')

    expect(mergeLines(base, local, server)).toEqual({ merged: server, clean: true })
  })

  test('reports a conflict when a hunk overlaps an identical change with extra lines', () => {
    const local = lines('ONE', 'TWO', 'three', 'four', 'five')
    const server = lines('one', 'TWO', 'three', 'four', 'five')

    expect(mergeLines(base, local, server).clean).toBe(false)
  })

  test('returns the server text when local is unchanged', () => {
    const server = lines('one', 'changed', 'three')

    expect(mergeLines(base, base, server)).toEqual({ merged: server, clean: true })
  })

  test('returns the local text when the server is unchanged', () => {
    const local = lines('one', 'changed', 'three')

    expect(mergeLines(base, local, base)).toEqual({ merged: local, clean: true })
  })

  test('returns the text when all three sides are identical', () => {
    expect(mergeLines(base, base, base)).toEqual({ merged: base, clean: true })
  })

  test('merges an insertion at the start with an edit at the end', () => {
    const local = lines('zero', 'one', 'two', 'three', 'four', 'five')
    const server = lines('one', 'two', 'three', 'four', 'FIVE')

    expect(mergeLines(base, local, server).merged).toBe(
      lines('zero', 'one', 'two', 'three', 'four', 'FIVE')
    )
  })

  test('merges an insertion at the end with an edit at the start', () => {
    const local = lines('ONE', 'two', 'three', 'four', 'five')
    const server = lines('one', 'two', 'three', 'four', 'five', 'six')

    expect(mergeLines(base, local, server).merged).toBe(
      lines('ONE', 'two', 'three', 'four', 'five', 'six')
    )
  })

  test('reports a conflict when both sides insert different lines at the same position', () => {
    const local = lines('one', 'two', 'three', 'four', 'five', 'six-local')
    const server = lines('one', 'two', 'three', 'four', 'five', 'six-server')

    expect(mergeLines(base, local, server).clean).toBe(false)
  })

  test('merges a line deletion with a distant edit', () => {
    const local = lines('one', 'three', 'four', 'five')
    const server = lines('one', 'two', 'three', 'four', 'FIVE')

    expect(mergeLines(base, local, server).merged).toBe(lines('one', 'three', 'four', 'FIVE'))
  })

  test('keeps the trailing newline when only the middle changes', () => {
    const withNewline = `${base}\n`
    const local = `${lines('ONE', 'two', 'three', 'four', 'five')}\n`
    const server = `${lines('one', 'two', 'three', 'four', 'FIVE')}\n`

    expect(mergeLines(withNewline, local, server).merged).toBe(
      `${lines('ONE', 'two', 'three', 'four', 'FIVE')}\n`
    )
  })

  test('keeps a trailing newline added on one side with a distant edit on the other', () => {
    const local = lines('ONE', 'two', 'three', 'four', 'five')
    const server = `${base}\n`

    expect(mergeLines(base, local, server)).toEqual({ merged: `${local}\n`, clean: true })
  })

  test('merges from an empty base when only one side wrote text', () => {
    expect(mergeLines('', 'hello', '')).toEqual({ merged: 'hello', clean: true })
  })

  test('reports a conflict when both sides wrote different text on an empty base', () => {
    expect(mergeLines('', 'hello', 'bonjour')).toEqual({ merged: 'bonjour', clean: false })
  })

  test('accepts a body emptied on one side when the other side is unchanged', () => {
    expect(mergeLines(base, '', base)).toEqual({ merged: '', clean: true })
  })

  test('ignores a change of line endings only', () => {
    const crlfBase = withLineEnding(base, '\r\n')

    expect(mergeLines(crlfBase, base, crlfBase)).toEqual({ merged: crlfBase, clean: true })
  })

  test('merges CRLF and LF sides and writes the server line ending', () => {
    const local = lines('ONE', 'two', 'three', 'four', 'five')
    const server = withLineEnding(lines('one', 'two', 'three', 'four', 'FIVE'), '\r\n')

    const result = mergeLines(base, local, server)

    expect(result.merged).toBe(withLineEnding(lines('ONE', 'two', 'three', 'four', 'FIVE'), '\r\n'))
  })

  test('converts the local text to the server line ending when the server is unchanged', () => {
    const crlfBase = withLineEnding(base, '\r\n')
    const local = lines('one', 'TWO', 'three', 'four', 'five')

    expect(mergeLines(crlfBase, local, crlfBase).merged).toBe(withLineEnding(local, '\r\n'))
  })

  test('returns the raw server text on conflict, whatever its line endings', () => {
    const local = lines('one', 'TWO-local', 'three', 'four', 'five')
    const server = withLineEnding(lines('one', 'TWO-server', 'three', 'four', 'five'), '\r\n')

    expect(mergeLines(base, local, server)).toEqual({ merged: server, clean: false })
  })
})

describe('laterTimestamp', () => {
  test('returns the later timestamp', () => {
    expect(laterTimestamp('2026-12-01T10:00:00.000Z', '2026-12-03T10:00:00.000Z')).toBe(
      '2026-12-03T10:00:00.000Z'
    )
  })

  test('compares instants, not strings', () => {
    expect(laterTimestamp('2026-12-01T10:00:00.000Z', '2026-12-01T11:30:00+02:00')).toBe(
      '2026-12-01T10:00:00.000Z'
    )
  })

  test('returns the first timestamp on a tie', () => {
    expect(laterTimestamp('2026-12-01T10:00:00Z', '2026-12-01T10:00:00.000Z')).toBe(
      '2026-12-01T10:00:00Z'
    )
  })
})

describe('mergeScalar', () => {
  test('takes the local value when only local changed', () => {
    expect(mergeScalar('a', 'b', 'a')).toEqual({ value: 'b', clean: true })
  })

  test('takes the server value when only the server changed', () => {
    expect(mergeScalar('a', 'a', 'c')).toEqual({ value: 'c', clean: true })
  })

  test('accepts the same change on both sides', () => {
    expect(mergeScalar(false, true, true)).toEqual({ value: true, clean: true })
  })

  test('reports a conflict when both sides changed differently', () => {
    expect(mergeScalar('a', 'b', 'c')).toEqual({ value: 'c', clean: false })
  })

  test('treats null as a regular value', () => {
    expect(mergeScalar<string | null>(null, '2026-12-01T10:00:00.000Z', null)).toEqual({
      value: '2026-12-01T10:00:00.000Z',
      clean: true,
    })
  })

  test('reports a conflict without a base when values differ', () => {
    expect(mergeScalar(undefined, 'b', 'c')).toEqual({ value: 'c', clean: false })
  })

  test('is clean without a base when values are equal', () => {
    expect(mergeScalar(undefined, 'b', 'b')).toEqual({ value: 'b', clean: true })
  })
})

describe('mergeBody', () => {
  test('delegates to the line merge when a base exists', () => {
    expect(mergeBody('a\nb\nc', 'A\nb\nc', 'a\nb\nC')).toEqual({ value: 'A\nb\nC', clean: true })
  })

  test('reports a conflict without a base when bodies differ', () => {
    expect(mergeBody(undefined, 'local', 'server')).toEqual({ value: 'server', clean: false })
  })

  test('is clean without a base when bodies differ only by line endings', () => {
    expect(mergeBody(undefined, 'a\nb', 'a\r\nb')).toEqual({ value: 'a\r\nb', clean: true })
  })
})

describe('scalarFieldMerger', () => {
  test('merges the given field against the base note', () => {
    const merger = scalarFieldMerger('title')

    expect(merger(note(), note({ title: 'Local' }), note())).toEqual({
      value: 'Local',
      clean: true,
    })
  })

  test('uses no base when the base note is null', () => {
    const merger = scalarFieldMerger('pinned')

    expect(merger(null, note({ pinned: true }), note())).toEqual({ value: false, clean: false })
  })
})

describe('noteFieldMergers', () => {
  test('has a merger for every mergeable field', () => {
    expect(Object.keys(noteFieldMergers).sort()).toEqual([...mergeableNoteFields].sort())
  })
})

describe('mergeNote', () => {
  const server = note({ revision: 5, sync_seq: 42, updated_at: '2026-12-05T10:00:00.000Z' })

  test('merges a title changed locally with a body changed on the server', () => {
    const local = note({ title: 'Weekly groceries', updated_at: '2026-12-04T10:00:00.000Z' })
    const changedServer = { ...server, body: 'apples\nbread\ncheese\ndates\nfigs\n' }

    const result = mergeNote(baseNote, local, changedServer)

    expect(result).toEqual({ note: { ...changedServer, title: 'Weekly groceries' }, clean: true })
  })

  test('merges every scalar field changed on one side only', () => {
    const local = note({ status: 'completed', pinned: true, agent_unread: true })
    const changedServer = {
      ...server,
      notebook_id: '0193a000-0000-7000-8000-0000000000b2',
      trashed_at: '2026-12-05T09:00:00.000Z',
    }

    const result = mergeNote(baseNote, local, changedServer)

    expect(result.note).toMatchObject({
      status: 'completed',
      pinned: true,
      agent_unread: true,
      notebook_id: '0193a000-0000-7000-8000-0000000000b2',
      trashed_at: '2026-12-05T09:00:00.000Z',
    })
  })

  test('merges bodies edited on distant lines on both sides', () => {
    const local = note({ body: 'APPLES\nbread\ncheese\ndates\neggs\n' })
    const changedServer = { ...server, body: 'apples\nbread\ncheese\ndates\nEGGS\n' }

    const result = mergeNote(baseNote, local, changedServer)

    expect(result).toMatchObject({
      note: { body: 'APPLES\nbread\ncheese\ndates\nEGGS\n' },
      clean: true,
    })
  })

  test('returns the server note unchanged when both sides edited the same body line', () => {
    const local = note({ body: 'apples\nbread\nbrie\ndates\neggs\n' })
    const changedServer = { ...server, body: 'apples\nbread\ncheddar\ndates\neggs\n' }

    expect(mergeNote(baseNote, local, changedServer)).toEqual({ note: changedServer, clean: false })
  })

  test('returns the server note unchanged when both sides changed the title differently', () => {
    const local = note({ title: 'Local title' })
    const changedServer = { ...server, title: 'Server title' }

    expect(mergeNote(baseNote, local, changedServer)).toEqual({ note: changedServer, clean: false })
  })

  test('accepts the same title change on both sides', () => {
    const local = note({ title: 'Same' })

    expect(mergeNote(baseNote, local, { ...server, title: 'Same' }).clean).toBe(true)
  })

  test('keeps the server identity and sync fields', () => {
    const local = note({
      title: 'Local',
      revision: 3,
      sync_seq: 10,
      created_at: '2026-11-30T10:00:00.000Z',
    })

    const { note: merged } = mergeNote(baseNote, local, server)

    expect(merged).toMatchObject({
      id: server.id,
      user_id: server.user_id,
      revision: 5,
      sync_seq: 42,
      created_at: server.created_at,
    })
  })

  test('uses the later updated_at of local and server', () => {
    const local = note({ title: 'Local', updated_at: '2026-12-06T10:00:00.000Z' })

    expect(mergeNote(baseNote, local, server).note.updated_at).toBe('2026-12-06T10:00:00.000Z')
  })

  test('keeps the server updated_at when it is later', () => {
    const local = note({ title: 'Local', updated_at: '2026-12-04T10:00:00.000Z' })

    expect(mergeNote(baseNote, local, server).note.updated_at).toBe(server.updated_at)
  })

  test('is clean without a base when local and server user fields are equal', () => {
    const local = note({ updated_at: '2026-12-06T10:00:00.000Z' })

    expect(mergeNote(null, local, server)).toEqual({
      note: { ...server, updated_at: local.updated_at },
      clean: true,
    })
  })

  test('reports a conflict without a base when a scalar field differs', () => {
    const local = note({ status: 'on_hold' })

    expect(mergeNote(null, local, server)).toEqual({ note: server, clean: false })
  })

  test('reports a conflict without a base when the bodies differ', () => {
    const local = note({ body: 'apples\n' })

    expect(mergeNote(null, local, server)).toEqual({ note: server, clean: false })
  })

  test('does not mutate its arguments', () => {
    const local = note({ title: 'Local' })
    const snapshot = structuredClone({ local, server })

    mergeNote(baseNote, local, server)

    expect({ local, server }).toEqual(snapshot)
  })
})

describe('resolveDeletion', () => {
  const alive = { deleted_at: null }
  const deleted = { deleted_at: '2026-12-05T10:00:00.000Z' }

  test('keeps the server version when local deleted and the server modified', () => {
    expect(resolveDeletion(deleted, alive)).toBe('keep_server')
  })

  test('restores the local version when the server deleted and local modified', () => {
    expect(resolveDeletion(alive, deleted)).toBe('restore_local')
  })

  test('keeps the server version when both sides deleted', () => {
    expect(resolveDeletion(deleted, deleted)).toBe('keep_server')
  })

  test('returns null when neither side deleted', () => {
    expect(resolveDeletion(alive, alive)).toBeNull()
  })
})
