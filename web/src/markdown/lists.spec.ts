// @vitest-environment jsdom
import { expect, test } from 'vitest'
import { listTargets, type ListTarget } from '@/helpers/list_conversion'
import { convertListAt, listAt, listKindAt } from './lists'
import { markdownParser } from './renderer'

/** Depth and text of each item, as the preview reads the note. */
function outline(body: string): string[] {
  let depth = 0
  return markdownParser()
    .parse(body, {})
    .flatMap((token) => {
      if (/_list_(open|close)$/.test(token.type)) depth += token.nesting
      return token.type === 'inline' ? [`${depth} ${token.content.replace(/^\[[ x]\] /, '')}`] : []
    })
}

test('converts a list into each kind', () => {
  const body = '- a\n- b'
  expect(convertListAt(body, 1, 'task')).toBe('- [ ] a\n- [ ] b')
  expect(convertListAt(body, 0, 'ordered')).toBe('1. a\n2. b')
  expect(convertListAt(body, 0, 'plain')).toBe('a\n\nb')
  expect(convertListAt('1. [x] a\n2. b', 0, 'bullet')).toBe('- a\n- b')
})

test('a mixed list keeps its checked tasks as a task list', () => {
  expect(convertListAt('- [x] a\n- b\n- [ ] c', 0, 'task')).toBe('- [x] a\n- [ ] b\n- [ ] c')
  expect(listKindAt('- [x] a\n- b', 0)).toBeNull()
  expect(listKindAt('- [x] a\n- [ ] b', 0)).toBe('task')
})

test('converts only the list asked for', () => {
  const body = '- a\n\nMOTOR\n\n- b\n- c\n\n```\n- code\n```'
  expect(convertListAt(body, 4, 'task')).toBe('- a\n\nMOTOR\n\n- [ ] b\n- [ ] c\n\n```\n- code\n```')
  expect(convertListAt(body, 2, 'task')).toBe(body)
  expect(convertListAt(body, 8, 'task')).toBe(body)
  expect(listAt(body, 8)).toBeNull()
})

const nested = '- a\n  - b\n    - c\n  - d\n- e'

test('numbers each level on its own and keeps the nesting', () => {
  const ordered = convertListAt(nested, 0, 'ordered')
  expect(ordered).toBe('1. a\n   1. b\n      1. c\n   2. d\n2. e')
  expect(convertListAt(ordered, 0, 'bullet')).toBe(nested)
})

test('the preview reads the same nesting after any conversion between lists', () => {
  const long = Array.from({ length: 11 }, (_, index) => `- item ${index}\n  - sub ${index}`).join('\n')
  for (const body of [nested, long, '*   wide\n    * sub\n*   next', '-\ttab\n\t- sub']) {
    for (const first of listTargets.filter((target) => target !== 'plain')) {
      const once = convertListAt(body, 0, first)
      expect(outline(once)).toEqual(outline(body))
      expect(outline(convertListAt(once, 0, 'bullet'))).toEqual(outline(body))
    }
  }
})

test('a nested list turned into plain text gives one paragraph per item', () => {
  const plain = convertListAt(nested, 2, 'plain')
  expect(plain).toBe('a\n\nb\n\nc\n\nd\n\ne')
  expect(outline(plain)).toEqual(['0 a', '0 b', '0 c', '0 d', '0 e'])
})

test('plain text stays apart from what surrounds the list', () => {
  expect(convertListAt('intro\n- a\n---', 1, 'plain')).toBe('intro\n\na\n\n---')
})

test('text, code and lazy lines of an item follow it', () => {
  const body = '- a\n  more\n\n  ```\n  - code\n  ```\n- b\nlazy'
  const ordered = '1. a\n   more\n\n   ```\n   - code\n   ```\n2. b\nlazy'
  expect(convertListAt(body, 0, 'ordered')).toBe(ordered)
  expect(convertListAt(ordered, 0, 'bullet')).toBe(body)
  expect(convertListAt(body, 0, 'plain')).toBe('a\nmore\n\n```\n- code\n```\n\nb\nlazy')
})

test('a quoted list stays quoted', () => {
  const body = '> - a\n>   - b\n> - c'
  expect(convertListAt(body, 0, 'ordered')).toBe('> 1. a\n>    1. b\n> 2. c')
  expect(convertListAt(body, 0, 'plain')).toBe('> a\n>\n> b\n>\n> c')
})

test('a loose list and an empty item are converted too', () => {
  expect(convertListAt('- a\n\n- b', 0, 'task')).toBe('- [ ] a\n\n- [ ] b')
  expect(convertListAt('- a\n-\n- c', 0, 'task')).toBe('- [ ] a\n- [ ] \n- [ ] c')
})

/** Structure of a note as the preview reads it: lists (whatever their kind), quotes, code and text. */
function structure(body: string): string[] {
  const path: string[] = []
  const found: string[] = []
  for (const { type, nesting, content } of markdownParser().parse(body, {})) {
    if (nesting === 1) path.push(type.replace(/^(bullet|ordered)_list/, 'list').replace('_open', ''))
    else if (nesting === -1) path.pop()
    else if (content) found.push(`${path.join('>')}: ${content.replace(/^\[[ xX]\] /, '')}`)
  }
  return found
}

const quoted = {
  'in an item': '- a\n  > - x\n  > - y\n- b',
  'in a loose item': '- a\n\n  > - x\n  >\n  > - y\n\n- b',
  'in a nested item': '- a\n  - b\n    > - x\n    >   more\n    > - y\n- c',
  'three levels down': '- a\n  - b\n    - c\n      > - x\n      >   - y\n- d',
  'in two quotes': '- a\n  > - x\n  >   > - y\n  >   >   more\n- b',
  'as the text of an item': '- a\n  > note\n  >\n  > more\n- b',
}

test.each(Object.entries(quoted))('a quote %s stays in it, whatever the kind', (_name, body) => {
  for (const target of ['task', 'bullet', 'ordered'] as const) {
    const once = convertListAt(body, 0, target)
    expect(structure(once)).toEqual(structure(body))
    expect(listKindAt(once, 0)).toBe(target)
    expect(convertListAt(once, 0, 'bullet')).toBe(body)
  }
})

test('a quoted list in an item has its own numbers', () => {
  expect(convertListAt(quoted['in an item'], 0, 'ordered')).toBe('1. a\n   > 1. x\n   > 2. y\n2. b')
})

test('a quoted list in a nested item stays quoted as plain text', () => {
  const plain = convertListAt(quoted['in a nested item'], 0, 'plain')
  expect(plain).toBe('a\n\nb\n\n> x\n> more\n>\n> y\n\nc')
})

test.each([
  ['a code block', '- ```js\n  x()\n  ```\n- b', '- ```js\n  x()\n  ```\n- [ ] b'],
  ['a heading', '- # T\n- b', '- # T\n- [ ] b'],
  ['a quote', '- > q\n- b', '- > q\n- [ ] b'],
  ['a list', '- - a\n  - b\n- c', '- - a\n  - [ ] b\n- [ ] c'],
])('an item that starts with %s gets no box, which would break it', (_name, body, tasks) => {
  expect(convertListAt(body, 0, 'task')).toBe(tasks)
  expect(structure(tasks)).toEqual(structure(body))
})

test('an item that starts with indented code keeps it', () => {
  const body = '-     code\n- b'
  expect(convertListAt(body, 0, 'ordered')).toBe('1.     code\n2. b')
  expect(convertListAt(body, 0, 'task')).toBe('-     code\n- [ ] b')
  expect(convertListAt(body, 0, 'plain')).toBe('    code\n\nb')
})

test.each<ListTarget>(['task', 'bullet', 'ordered', 'plain'])(
  'a note without a list is left alone (%s)',
  (target) => {
    expect(convertListAt('', 0, target)).toBe('')
    expect(convertListAt('text', 9, target)).toBe('text')
  }
)
