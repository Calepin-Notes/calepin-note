import { expect, test } from 'vitest'
import { inflateWindows } from './import_archive'

const entry = (path: string, size: number) => ({ path, size })

test('groups entries in order, a few at a time', () => {
  const entries = ['a', 'b', 'c', 'd', 'e'].map((path) => entry(path, 1))

  expect(inflateWindows(entries, { entries: 2, bytes: 100 })).toEqual([['a', 'b'], ['c', 'd'], ['e']])
})

test('closes a window before it holds too many bytes', () => {
  const entries = [entry('a', 60), entry('b', 60), entry('c', 30)]

  expect(inflateWindows(entries, { entries: 10, bytes: 100 })).toEqual([['a'], ['b', 'c']])
})

test('gives an entry larger than the limit a window of its own', () => {
  const entries = [entry('a', 10), entry('big', 500), entry('c', 10)]

  expect(inflateWindows(entries, { entries: 10, bytes: 100 })).toEqual([['a'], ['big'], ['c']])
})

test('has no window without entries', () => {
  expect(inflateWindows([])).toEqual([])
})
