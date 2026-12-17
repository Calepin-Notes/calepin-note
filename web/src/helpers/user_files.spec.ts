import { expect, test } from 'vitest'
import {
  parseUserFilesEnabled,
  readUserFilesEnabled,
  stylesFileState,
  userFileErrorMessage,
  userFilesSettingName,
  userFileStateLabel,
} from './user_files'

test('is on only when the stored switch is true', () => {
  expect(parseUserFilesEnabled('true')).toBe(true)
  expect(parseUserFilesEnabled('false')).toBe(false)
  expect(parseUserFilesEnabled(null)).toBe(false)
  expect(parseUserFilesEnabled('"true"')).toBe(false)
  expect(parseUserFilesEnabled('{oops')).toBe(false)
})

test('reads the switch of this device under its own name', () => {
  const storage = { getItem: (key: string) => (key === userFilesSettingName ? 'true' : null) }

  expect(readUserFilesEnabled(storage)).toBe(true)
})

test('treats an unreadable storage as off', () => {
  const storage = {
    getItem: () => {
      throw new Error('denied')
    },
  }

  expect(readUserFilesEnabled(storage)).toBe(false)
})

test('takes the message of what init.js threw', () => {
  expect(userFileErrorMessage(new TypeError('x is not a function'))).toBe('x is not a function')
  expect(userFileErrorMessage(new Error(''))).toBe('Error')
  expect(userFileErrorMessage('plain')).toBe('plain')
  expect(userFileErrorMessage(42)).toBeNull()
  expect(userFileErrorMessage(undefined)).toBeNull()
})

test('tells a missing style sheet from one that did not load', () => {
  expect(stylesFileState(false, false)).toEqual({ kind: 'missing' })
  expect(stylesFileState(true, true)).toEqual({ kind: 'loaded' })
  expect(stylesFileState(true, false)).toEqual({ kind: 'failed', message: null })
})

test('labels a failure with its message when there is one', () => {
  expect(userFileStateLabel({ kind: 'failed', message: 'boom' })).toEqual({
    key: 'failedWith',
    params: { message: 'boom' },
  })
  expect(userFileStateLabel({ kind: 'failed', message: null })).toEqual({ key: 'failed', params: {} })
  expect(userFileStateLabel({ kind: 'loaded' })).toEqual({ key: 'loaded', params: {} })
})
