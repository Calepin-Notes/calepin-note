import { expect, test } from 'vitest'
import exported from '../../../scripts/fixtures/apple-note.html?raw'
import { collectSources, parseSource } from './importer'

/**
 * Contract between the Apple Notes export script and the import: the file
 * read here is the exact output `scripts/export-apple-notes.test.mjs`
 * expects from the script. A change of that output breaks this test.
 */
test('imports the document the Apple Notes export script writes', async () => {
  const file = new File([exported], 'Tarte aux pommes & poires.html', { lastModified: 0 })
  const { sources } = await collectSources([file])
  const [source] = sources
  if (!source) throw new Error('Expected one source')

  const note = await parseSource(source, '2026-12-10T12:00:00.000Z')

  expect(note).toMatchObject({
    title: 'Tarte aux pommes & poires',
    created_at: '2023-09-14T08:15:00.000Z',
    updated_at: '2024-02-03T17:40:00.000Z',
    images: 2,
  })
  expect(note.body).toBe(
    [
      'Ingrédients :',
      '',
      '- 3 pommes',
      '',
      '<!-- image: Tarte aux pommes & poires.assets/image-1.png -->',
      '',
      '<!-- image: Tarte aux pommes & poires.assets/image-2.jpg -->',
    ].join('\n')
  )
})
