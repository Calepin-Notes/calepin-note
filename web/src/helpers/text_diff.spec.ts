import { expect, test } from 'vitest'
import { minimalChange } from './text_diff'

const apply = (before: string, after: string) => {
  const change = minimalChange(before, after)
  return change ? before.slice(0, change.from) + change.insert + before.slice(change.to) : before
}

test('replaces only what differs', () => {
  expect(minimalChange('- [ ] milk\n- [ ] eggs', '- [x] milk\n- [ ] eggs')).toEqual({ from: 3, to: 4, insert: 'x' })
})

test('describes insertions and deletions', () => {
  expect(minimalChange('abc', 'abXc')).toEqual({ from: 2, to: 2, insert: 'X' })
  expect(minimalChange('abXc', 'abc')).toEqual({ from: 2, to: 3, insert: '' })
})

test('returns null for equal texts', () => {
  expect(minimalChange('same', 'same')).toBeNull()
})

test('does not overlap prefix and suffix on repeated text', () => {
  expect(apply('aaa', 'aaaa')).toBe('aaaa')
  expect(apply('abab', 'ab')).toBe('ab')
})

test('never splits an emoji', () => {
  const change = minimalChange('a😀b', 'a😃b')
  expect(change).toEqual({ from: 1, to: 3, insert: '😃' })
})
