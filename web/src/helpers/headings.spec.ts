import { expect, test } from 'vitest'
import { extractHeadings, isFenceLine, slugCounter, slugify } from './headings'

test('slugifies like GitHub, keeping accented letters', () => {
  expect(slugify(' Hello, World! ')).toBe('hello-world')
  expect(slugify('Été 2026 : bilan')).toBe('été-2026--bilan')
})

test('numbers duplicate slugs', () => {
  const unique = slugCounter()
  expect([unique('Intro'), unique('Intro'), unique('Intro')]).toEqual(['intro', 'intro-1', 'intro-2'])
})

test('extracts headings with level, slug and line', () => {
  expect(extractHeadings('# Title\ntext\n## Part ##\n### Part')).toEqual([
    { level: 1, text: 'Title', slug: 'title', line: 1 },
    { level: 2, text: 'Part', slug: 'part', line: 3 },
    { level: 3, text: 'Part', slug: 'part-1', line: 4 },
  ])
})

test('ignores headings inside fenced code and lines without a space', () => {
  expect(extractHeadings('```\n# not\n```\n#nope\n# yes')).toEqual([
    { level: 1, text: 'yes', slug: 'yes', line: 5 },
  ])
})

test('returns nothing for an empty body', () => {
  expect(extractHeadings('')).toEqual([])
})

test('detects fence lines', () => {
  expect(isFenceLine('```ts')).toBe(true)
  expect(isFenceLine('~~~')).toBe(true)
  expect(isFenceLine('    ```')).toBe(false)
})
