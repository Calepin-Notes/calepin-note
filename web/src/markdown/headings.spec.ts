import { expect, test } from 'vitest'
import { noteHeadings } from './headings'

test('lists headings with level, slug and line, ignoring fenced code', () => {
  expect(noteHeadings('# Title\ntext\n\n```\n# not\n```\n## Part ##\n### Part')).toEqual([
    { level: 1, text: 'Title', slug: 'title', line: 1 },
    { level: 2, text: 'Part', slug: 'part', line: 7 },
    { level: 3, text: 'Part', slug: 'part-1', line: 8 },
  ])
})

test('slugs a heading holding a link from its visible text', () => {
  expect(noteHeadings('# See [docs](https://a.b)')[0]?.slug).toBe('see-docs')
})

test('counts setext headings and headings inside quotes', () => {
  const slugs = noteHeadings('Intro\n===\n\n> # Intro\n\n# Intro').map(({ slug }) => slug)
  expect(slugs).toEqual(['intro', 'intro-1', 'intro-2'])
})

test('reads notes with Windows line endings', () => {
  expect(noteHeadings('# One\r\ntext\r\n## Two\r\n').map(({ text }) => text)).toEqual(['One', 'Two'])
})

test('returns nothing for an empty body', () => {
  expect(noteHeadings('')).toEqual([])
})
