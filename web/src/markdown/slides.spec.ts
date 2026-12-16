import { expect, test } from 'vitest'
import { slideStartLines, splitSlides } from './slides'

test('cuts a note at its first and second level headings', () => {
  expect(splitSlides('# One\nintro\n## Two\ntext\n# Three')).toEqual([
    '# One\nintro',
    '## Two\ntext',
    '# Three',
  ])
})

test('keeps third level headings and below inside their slide', () => {
  expect(splitSlides('## Plan\n### Step\ndetail\n#### More')).toEqual([
    '## Plan\n### Step\ndetail\n#### More',
  ])
})

test('makes a slide of the text before the first heading', () => {
  expect(splitSlides('Opening words\n\n# First')).toEqual(['Opening words', '# First'])
})

test('ignores headings inside fenced code, quotes and lists', () => {
  const body = '# Code\n```md\n# not a slide\n```\n> # quoted\n- ## listed'
  expect(splitSlides(body)).toEqual([body])
})

test('starts slides at setext headings too', () => {
  expect(splitSlides('Title\n=====\ntext\n\nPart\n----\nmore')).toEqual([
    'Title\n=====\ntext',
    'Part\n----\nmore',
  ])
})

test('reads notes with Windows line endings', () => {
  expect(splitSlides('# One\r\na\r\n## Two\r\nb')).toEqual(['# One\na', '## Two\nb'])
})

test('drops blank slides', () => {
  expect(splitSlides('\n\n# One\n\n\n# Two\n\n')).toEqual(['# One', '# Two'])
})

test('gives a single slide to a note without headings', () => {
  expect(splitSlides('Just a paragraph\n\n- a list')).toEqual(['Just a paragraph\n\n- a list'])
})

test('gives no slide to an empty or blank note', () => {
  expect(splitSlides('')).toEqual([])
  expect(splitSlides('  \n\n ')).toEqual([])
})

test('lists the 0-based start line of each slide heading', () => {
  expect(slideStartLines('text\n# One\n### sub\n## Two')).toEqual([1, 3])
})
