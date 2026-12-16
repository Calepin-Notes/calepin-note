import { expect, test, vi } from 'vitest'
import { deepLinkNoteId, takeDeepLinkNote } from './desktop_deep_link'

const ID = '01890a5d-ac96-774b-bcce-b302099a8057'

test('accepts a note id', () => {
  expect(deepLinkNoteId(ID)).toBe(ID)
})

test('refuses nothing, or anything but a string', () => {
  expect(deepLinkNoteId(null)).toBeNull()
  expect(deepLinkNoteId(undefined)).toBeNull()
  expect(deepLinkNoteId(42)).toBeNull()
  expect(deepLinkNoteId({ id: ID })).toBeNull()
})

test('refuses what cannot be one of the app ids', () => {
  expect(deepLinkNoteId('')).toBeNull()
  expect(deepLinkNoteId('../settings')).toBeNull()
  expect(deepLinkNoteId('a/b')).toBeNull()
  expect(deepLinkNoteId('https://example.com')).toBeNull()
  expect(deepLinkNoteId('a b')).toBeNull()
  expect(deepLinkNoteId('a'.repeat(65))).toBeNull()
})

test('opens the note the native side hands over', async () => {
  const open = vi.fn()

  await takeDeepLinkNote(() => Promise.resolve(ID), open)

  expect(open).toHaveBeenCalledExactlyOnceWith(ID)
})

test('opens nothing when no link is waiting', async () => {
  const open = vi.fn()

  await takeDeepLinkNote(() => Promise.resolve(null), open)

  expect(open).not.toHaveBeenCalled()
})

test('opens nothing for an invalid id', async () => {
  const open = vi.fn()

  await takeDeepLinkNote(() => Promise.resolve('javascript:alert(1)'), open)

  expect(open).not.toHaveBeenCalled()
})

test('opens nothing when the native side fails', async () => {
  const open = vi.fn()

  await takeDeepLinkNote(() => Promise.reject(new Error('no IPC')), open)

  expect(open).not.toHaveBeenCalled()
})
