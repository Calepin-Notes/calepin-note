import { expect, test } from 'vitest'
import apple from './fixtures/apple_note.html?raw'
import { imagePlaceholder } from '@/helpers/import_text'
import { readHtmlNote } from './html_note'

test('reads the title and dates of the head', () => {
  const note = readHtmlNote(apple)

  expect(note).toMatchObject({
    title: 'Tarte aux pommes',
    created: '2023-09-14T08:15:00.000Z',
    updated: '2024-02-03T17:40:00.000Z',
    tags: [],
  })
})

test('removes the heading that repeats the title', () => {
  const note = readHtmlNote(apple)

  expect(note.root.querySelector('h1')).toBeNull()
  expect(note.root.textContent).toContain('Ingrédients')
})

test('keeps a heading that differs from the title', () => {
  const note = readHtmlNote('<title>File</title><h1>Chapter one</h1><p>Text</p>')

  expect(note.title).toBe('File')
  expect(note.root.querySelector('h1')?.textContent).toBe('Chapter one')
})

test('keeps a later heading equal to the title', () => {
  const note = readHtmlNote('<title>Pie</title><p>Intro</p><h1>Pie</h1>')

  expect(note.root.querySelector('h1')).not.toBeNull()
})

test('takes the first heading as the title of a fragment', () => {
  const note = readHtmlNote('<div><h1>Trip   plan</h1></div><div>Pack bags</div>')

  expect(note.title).toBe('Trip plan')
  expect(note.root.textContent?.trim()).toBe('Pack bags')
})

test('has no title without title element or heading', () => {
  expect(readHtmlNote('<p>Only text</p>').title).toBeNull()
})

test('reads tags from the keywords', () => {
  expect(readHtmlNote('<meta name="keywords" content="food, weekly ,"><p>x</p>').tags).toEqual([
    'food',
    'weekly',
  ])
})

test('replaces local images by placeholders and keeps web images', () => {
  const note = readHtmlNote(
    '<p><img src="a.png" alt="A [cat]"><img src="https://example.test/b.png"><img src="data:image/png;base64,AAAA"></p>'
  )

  expect(note.imageMarkers).toEqual(['<!-- image: a.png alt="A (cat)" -->', '<!-- image: inline -->'])
  expect(note.inlineImages).toEqual(['data:image/png;base64,AAAA'])
  expect(note.root.querySelectorAll('img')).toHaveLength(1)
  expect(note.root.textContent).toBe(`${imagePlaceholder(0)}${imagePlaceholder(1)}`)
})

test('removes scripts, styles and empty lines', () => {
  const note = readHtmlNote('<style>p{}</style><script>alert(1)</script><div><br></div><p>Text</p>')

  expect(note.root.innerHTML).toBe('<p>Text</p>')
})
