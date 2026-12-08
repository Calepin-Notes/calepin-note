import { expect, test } from 'vitest'
import { draftBaseOf, draftGuard, isOwnContent, isStaleDraft, rebaseDraft } from './draft_sync'

const base = { revision: 2, title: 'Title', body: 'a\nb\nc' }

test('builds a base from a note', () => {
  expect(draftBaseOf({ revision: 3, title: 'T', body: 'B' })).toEqual({ revision: 3, title: 'T', body: 'B' })
})

test('guards only the fields being saved', () => {
  expect(draftGuard(base, { body: 'x' })).toEqual({ revision: 2, expected: { body: 'a\nb\nc' } })
})

test('a save on the same revision is never stale', () => {
  const guard = draftGuard(base, { body: 'x' })

  expect(isStaleDraft({ ...base, body: 'from another tab' }, guard)).toBe(false)
})

test('a save is stale when the revision and a saved field changed', () => {
  const guard = draftGuard(base, { body: 'x' })

  expect(isStaleDraft({ revision: 3, title: 'Title', body: 'server' }, guard)).toBe(true)
})

test('a save is not stale when only an unsaved field changed on the server', () => {
  const guard = draftGuard(base, { body: 'x' })

  expect(isStaleDraft({ revision: 3, title: 'Server title', body: 'a\nb\nc' }, guard)).toBe(false)
})

test('recognises the stored content before and after the save in flight', () => {
  expect(isOwnContent(base, base, null)).toBe(true)
  expect(isOwnContent({ title: 'Title', body: 'saved' }, base, { body: 'saved' })).toBe(true)
  expect(isOwnContent({ title: 'Title', body: 'server' }, base, { body: 'saved' })).toBe(false)
  expect(isOwnContent({ title: 'Title', body: 'server' }, base, null)).toBe(false)
})

test('keeps edits on other lines on top of the stored version', () => {
  const rebased = rebaseDraft(base, { title: 'Title', body: 'A\nb\nc' }, { title: 'Title', body: 'a\nb\nC' })

  expect(rebased).toEqual({ title: 'Title', body: 'A\nb\nC', changes: { body: 'A\nb\nC' }, clashed: false })
})

test('takes the stored version where the edits clash', () => {
  const rebased = rebaseDraft(
    base,
    { title: 'Mine', body: 'a\nmine\nc' },
    { title: 'Theirs', body: 'a\ntheirs\nc' }
  )

  expect(rebased).toEqual({ title: 'Theirs', body: 'a\ntheirs\nc', changes: null, clashed: true })
})

test('has nothing to save when the draft had no edit', () => {
  const rebased = rebaseDraft(base, base, { title: 'New', body: 'new' })

  expect(rebased).toEqual({ title: 'New', body: 'new', changes: null, clashed: false })
})

test('keeps a title edit when only the body changed on the server', () => {
  const rebased = rebaseDraft(base, { title: 'Mine', body: 'a\nb\nc' }, { title: 'Title', body: 'server' })

  expect(rebased).toEqual({ title: 'Mine', body: 'server', changes: { title: 'Mine' }, clashed: false })
})

test('flags a clash on adjacent lines', () => {
  const rebased = rebaseDraft(base, { title: 'Title', body: 'a\nB\nc' }, { title: 'Title', body: 'a\nb\nC' })

  expect(rebased).toMatchObject({ body: 'a\nb\nC', clashed: true })
})
