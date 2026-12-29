import { expect, test } from 'vitest'
import { isListLine, listRegion, renumberEdits } from './ordered_list'

const apply = (text: string, within?: { start: number; end: number }) => {
  const lines = text.split('\n')
  renumberEdits(lines, within).map((edit) => {
    const line = lines[edit.line] ?? ''
    lines[edit.line] = line.slice(0, edit.from) + edit.insert + line.slice(edit.to)
    return edit
  })
  return lines.join('\n')
}

test('renumbers a list from its first number', () => {
  expect(apply('1. a\n1. b\n5. c')).toBe('1. a\n2. b\n3. c')
  expect(apply('3) a\n9) b')).toBe('3) a\n4) b')
})

test('returns no edit for a correct list', () => {
  expect(renumberEdits(['1. a', '2. b'])).toEqual([])
})

test('numbers nested lists on their own', () => {
  expect(apply('1. a\n   1. x\n   7. y\n2. b\n4. c')).toBe('1. a\n   1. x\n   2. y\n2. b\n3. c')
})

test('a nested list restarts after its parent item', () => {
  expect(apply('1. a\n   1. x\n2. b\n   4. y')).toBe('1. a\n   1. x\n2. b\n   4. y')
})

test('a paragraph or a bullet at the same level starts a new list', () => {
  expect(apply('1. a\n2. b\n\ntext\n\n5. c\n9. d')).toBe('1. a\n2. b\n\ntext\n\n5. c\n6. d')
  expect(apply('1. a\n- b\n4. c')).toBe('1. a\n- b\n4. c')
})

test('blank lines inside a loose list keep the numbering', () => {
  expect(apply('1. a\n\n1. b')).toBe('1. a\n\n2. b')
})

test('leaves fenced code alone', () => {
  expect(apply('```\n1. a\n1. b\n```\n1. c\n1. d')).toBe('```\n1. a\n1. b\n```\n1. c\n2. d')
})

test('numbers the list after a block whose code holds a fence of the other kind', () => {
  expect(apply('`````\n~~~\n`````\n1. a\n1. b')).toBe('`````\n~~~\n`````\n1. a\n2. b')
  expect(apply('````\n```\n1. x\n1. y\n````\n1. a\n1. b')).toBe('````\n```\n1. x\n1. y\n````\n1. a\n2. b')
})

test('continues a list after the code block of an item, blank lines in the code included', () => {
  const list = (last: string) => `1. a\n   \`\`\`\n   ~~~\n\n   1. x\n   1. y\n   \`\`\`\n${last}. b`
  expect(apply(list('1'))).toBe(list('2'))
})

test('a code block ends the lists nested deeper than its fence', () => {
  const text = '1. a\n   1. b\n      1. c\n   ```\n   x\n   ```\n      5. d'
  expect(apply(text)).toBe(text)
})

test('leaves the code of a fence indented with a tab alone', () => {
  const text = '- a\n\t```\n\t1. x\n\t1. y\n\t```'
  expect(apply(text)).toBe(text)
})

test('numbers the items of a nested list across blank lines', () => {
  expect(apply('1. a\n   1. x\n\n   1. y\n\n\n   1. z')).toBe('1. a\n   1. x\n\n   2. y\n\n\n   3. z')
  expect(apply('1. a\n   1. x\n  \n   1. y')).toBe('1. a\n   1. x\n  \n   2. y')
})

test('a nested list after a blank line starts again under the next item', () => {
  const text = '1. a\n   1. x\n\n2. b\n\n   1. y'
  expect(apply(text)).toBe(text)
})

test('text of the outer item between two nested lists ends the first one', () => {
  const text = '1. a\n\n   text\n\n   1. x\n\n  more\n\n   1. y'
  expect(apply(text)).toBe(text)
})

test('leaves the code of a nested item alone after a blank line', () => {
  const text = '1. a\n   - b\n     - c\n\n       ```\n       - [ ] code\n       5. x\n       9. y\n       ```'
  expect(apply(text)).toBe(text)
})

test('leaves the code of a deeply nested item alone, and numbers the items after it', () => {
  const list = (last: string) =>
    `1. a\n   - b\n     1. c\n        \`\`\`\n        5. x\n        9. y\n        \`\`\`\n     ${last}. d`
  expect(apply(list('1'))).toBe(list('2'))
})

test('numbers items whose code starts on their own line', () => {
  const list = (last: string) => `1. \`\`\`\n   5. x\n   5. y\n   \`\`\`\n${last}. \`\`\`\n   z\n   \`\`\``
  expect(apply(list('1'))).toBe(list('2'))
})

test('renumbers inside block quotes', () => {
  expect(apply('> 1. a\n> 1. b')).toBe('> 1. a\n> 2. b')
})

test('limits edits to a range of lines', () => {
  expect(apply('1. a\n1. b\n\ntext\n1. c\n1. d', { start: 4, end: 5 })).toBe('1. a\n1. b\n\ntext\n1. c\n2. d')
})

test('finds the block around an edit', () => {
  const lines = ['intro', '1. a', '2. b', '', 'outro']
  expect(listRegion(lines, 2, 2)).toEqual({ start: 1, end: 3 })
  expect(listRegion([], 0, 0)).toEqual({ start: 0, end: -1 })
})

test('detects list lines', () => {
  expect(isListLine('  - a')).toBe(true)
  expect(isListLine('12. a')).toBe(true)
  expect(isListLine('text')).toBe(false)
})
