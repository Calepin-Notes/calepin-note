import { expect, test } from 'vitest'
import apple from './fixtures/apple_note.html?raw'
import { readHtmlNote } from './html_note'
import { htmlToMarkdown } from './html_to_markdown'

function bodyOf(html: string): HTMLElement {
  return new DOMParser().parseFromString(html, 'text/html').body
}

test('converts headings, emphasis, links and code', async () => {
  const html =
    '<h2>Plan</h2><p>Some <strong>bold</strong> and <em>soft</em> <a href="https://example.test">link</a>.</p><pre><code>x = 1</code></pre>'

  expect(await htmlToMarkdown(bodyOf(html))).toBe(
    '## Plan\n\nSome **bold** and *soft* [link](https://example.test).\n\n```\nx = 1\n```'
  )
})

test('writes lists with one space after the marker', async () => {
  const html =
    '<ul><li>one</li><li>two<ul><li>nested</li></ul></li></ul><ol start="3"><li>three</li><li>four</li></ol>'

  expect(await htmlToMarkdown(bodyOf(html))).toBe('- one\n- two\n  - nested\n\n3. three\n4. four')
})

test('converts checkboxes to task list items', async () => {
  const html = '<ul><li><input type="checkbox" checked> done</li><li><input type="checkbox"> todo</li></ul>'

  expect(await htmlToMarkdown(bodyOf(html))).toBe('- [x] done\n- [ ] todo')
})

test('converts a table without header row', async () => {
  const html =
    '<table><tbody><tr><td>Oven</td><td>Time</td></tr><tr><td>180 °C</td><td>30 min</td></tr></tbody></table>'

  const markdown = await htmlToMarkdown(bodyOf(html))

  expect(markdown.split('\n').slice(1)).toEqual(['| --- | --- |', '| Oven | Time |', '| 180 °C | 30 min |'])
})

test('puts image markers back at their place', async () => {
  const note = readHtmlNote('<p>Before</p><p><img src="a.png"></p><p>After</p>')

  expect(await htmlToMarkdown(note.root, note.imageMarkers)).toBe('Before\n\n<!-- image: a.png -->\n\nAfter')
})

test('converts a note exported from Apple Notes', async () => {
  const note = readHtmlNote(apple)

  expect(await htmlToMarkdown(note.root, note.imageMarkers)).toBe(
    [
      'Ingrédients pour **6 personnes** :',
      '',
      '- 3 pommes',
      '- 200 g de farine',
      '',
      '*Préparation*',
      '',
      '1. Étaler la pâte',
      '2. Cuire 30 min',
      '',
      '<!-- image: Tarte aux pommes.assets/image-1.png -->',
      '',
      '[La recette d’origine](https://example.test/recette)',
      '',
      '|     |     |',
      '| --- | --- |',
      '| Four | Durée |',
      '| 180 °C | 30 min |',
      '',
      'Bon appétit !',
    ].join('\n')
  )
})
