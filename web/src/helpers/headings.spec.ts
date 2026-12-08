import { expect, test } from 'vitest'
import { headingsFromTokens, headingText, isFenceLine, slugCounter, slugify, type HeadingToken } from './headings'

test('slugifies like GitHub, keeping accented letters', () => {
  expect(slugify(' Hello, World! ')).toBe('hello-world')
  expect(slugify('Été 2026 : bilan')).toBe('été-2026--bilan')
})

test('numbers duplicate slugs', () => {
  const unique = slugCounter()
  expect([unique('Intro'), unique('Intro'), unique('Intro')]).toEqual(['intro', 'intro-1', 'intro-2'])
})

const token = (type: string, extra: Partial<HeadingToken> = {}): HeadingToken => ({
  type,
  tag: '',
  map: null,
  content: '',
  children: null,
  ...extra,
})

test('reads the plain text of a heading, without link or emphasis syntax', () => {
  const inline = token('inline', {
    children: [token('text', { content: 'See ' }), token('link_open'), token('text', { content: 'docs' }), token('link_close'), token('code_inline', { content: 'x' })],
  })
  expect(headingText(inline)).toBe('See docsx')
  expect(headingText(undefined)).toBe('')
})

test('lists headings with level, unique slug and 1-based line', () => {
  const heading = (tag: string, line: number, text: string) => [
    token('heading_open', { tag, map: [line, line + 1] }),
    token('inline', { children: [token('text', { content: text })] }),
    token('heading_close', { tag }),
  ]
  const tokens = [...heading('h1', 0, 'Title'), token('paragraph_open'), ...heading('h2', 2, 'Part'), ...heading('h3', 3, 'Part')]

  expect(headingsFromTokens(tokens)).toEqual([
    { level: 1, text: 'Title', slug: 'title', line: 1 },
    { level: 2, text: 'Part', slug: 'part', line: 3 },
    { level: 3, text: 'Part', slug: 'part-1', line: 4 },
  ])
})

test('detects fence lines', () => {
  expect(isFenceLine('```ts')).toBe(true)
  expect(isFenceLine('~~~')).toBe(true)
  expect(isFenceLine('    ```')).toBe(false)
})
