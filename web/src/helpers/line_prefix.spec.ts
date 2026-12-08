import { expect, test } from 'vitest'
import { applyLineKind, lineKindOf, splitLine } from './line_prefix'

test('splits indentation, marker and text', () => {
  expect(splitLine('  - [x] done')).toEqual({ indent: '  ', marker: '- [x] ', text: 'done' })
  expect(splitLine('## Title')).toEqual({ indent: '', marker: '## ', text: 'Title' })
  expect(splitLine('plain')).toEqual({ indent: '', marker: '', text: 'plain' })
})

test('detects the kind of a line', () => {
  expect(lineKindOf('- [ ] a')).toBe('task')
  expect(lineKindOf('* a')).toBe('bullet')
  expect(lineKindOf('3) a')).toBe('ordered')
  expect(lineKindOf('> a')).toBe('quote')
  expect(lineKindOf('### a')).toBe('h3')
  expect(lineKindOf('#### a')).toBeNull()
  expect(lineKindOf('text')).toBeNull()
})

test('replaces the marker with another kind', () => {
  expect(applyLineKind('- item', 'task')).toBe('- [ ] item')
  expect(applyLineKind('# Title', 'h2')).toBe('## Title')
  expect(applyLineKind('  - item', 'ordered', 2)).toBe('  3. item')
  expect(applyLineKind('text', 'quote')).toBe('> text')
})

test('removes the marker when the line already is of that kind', () => {
  expect(applyLineKind('## Title', 'h2')).toBe('Title')
  expect(applyLineKind('  - [x] done', 'task')).toBe('  done')
})

test('headings drop the indentation', () => {
  expect(applyLineKind('  - item', 'h1')).toBe('# item')
})
