import { strToU8, zipSync } from 'fflate'
import { expect, test, vi } from 'vitest'
import apple from './fixtures/apple_note.html?raw'
import { collectSources, parseSource } from './importer'

const now = '2026-12-10T12:00:00.000Z'

function picked(
  name: string,
  content: BlobPart,
  options: { folderPath?: string; lastModified?: number } = {}
): File {
  const file = new File([content], name, { lastModified: options.lastModified ?? 0 })
  Object.defineProperty(file, 'webkitRelativePath', { value: options.folderPath ?? '' })
  return file
}

function only<T>(items: readonly T[]): T {
  const [item] = items
  if (item === undefined) throw new Error('Expected one source')
  return item
}

test('lists picked files at the top level', async () => {
  const { sources, skipped } = await collectSources([picked('a.md', 'A'), picked('b.html', '<p>B</p>')])

  expect(sources.map((source) => [source.path, source.kind, source.folders])).toEqual([
    ['a.md', 'markdown', []],
    ['b.html', 'html', []],
  ])
  expect(skipped).toEqual([])
})

test('turns the sub-folders of a picked folder into notebooks', async () => {
  const { sources } = await collectSources([
    picked('roadmap.md', 'x', { folderPath: 'export/Work/Projects/roadmap.md' }),
    picked('loose.md', 'x', { folderPath: 'export/loose.md' }),
  ])

  expect(sources.map((source) => source.folders)).toEqual([['Work', 'Projects'], []])
})

test('leaves system files and images out of the notes, and reports unreadable kinds', async () => {
  const { sources, skipped } = await collectSources([
    picked('.DS_Store', 'x'),
    picked('photo.png', 'x'),
    picked('budget.pdf', 'x'),
  ])

  expect(sources).toEqual([])
  expect(skipped).toEqual([{ path: 'budget.pdf', reason: 'unsupported' }])
})

test('opens archives and keeps their folders', async () => {
  const zip = zipSync({ 'Home/Pie.md': strToU8('# Pie'), 'notes.txt': strToU8('x') })

  const { sources, skipped } = await collectSources([picked('export.zip', zip as Uint8Array<ArrayBuffer>)])

  expect(sources.map((source) => [source.path, source.folders])).toEqual([['Home/Pie.md', ['Home']]])
  expect(skipped).toEqual([{ path: 'notes.txt', reason: 'unsupported' }])
})

test('gives each note file the images picked with it', async () => {
  const zip = zipSync({ 'Home/Pie.md': strToU8('# Pie'), 'Home/pie.png': strToU8('ZIP') })

  const { sources } = await collectSources([
    picked('trip.md', 'x', { folderPath: 'export/Travel/trip.md' }),
    picked('Map.PNG', 'PICKED', { folderPath: 'export/Travel/Map.PNG' }),
    picked('export.zip', zip as Uint8Array<ArrayBuffer>),
  ])

  const [trip, pie] = sources
  expect([...(trip?.images.keys() ?? [])]).toEqual(['export/travel/map.png'])
  expect([...(pie?.images.keys() ?? [])]).toEqual(['home/pie.png'])
  const map = await trip?.images.get('export/travel/map.png')?.file()
  expect([map?.name, map?.type, await map?.text()]).toEqual(['Map.PNG', 'image/png', 'PICKED'])
})

test('reads files the desktop app hands over, images included, only when needed', async () => {
  const handed = (path: string, content: string) => ({
    path,
    stripRoot: true,
    file: {
      size: content.length,
      lastModified: 0,
      arrayBuffer: vi.fn(async () => new TextEncoder().encode(content).buffer),
    },
  })
  const note = handed('Vault/Trip.md', '![](map.png)')
  const map = handed('Vault/map.png', 'MAP')

  const { sources } = await collectSources([note, map])

  expect(note.file.arrayBuffer).not.toHaveBeenCalled()
  expect(sources).toMatchObject([{ path: 'Vault/Trip.md', folders: [] }])
  const image = await sources[0]?.images.get('vault/map.png')?.file()
  expect([image?.name, image?.type, await image?.text()]).toEqual(['map.png', 'image/png', 'MAP'])
})

test('keeps the data of the inline images of an HTML file', async () => {
  const { sources } = await collectSources([
    picked('Pie.html', '<p>Bake <img src="data:image/png;base64,AAAA"></p>'),
  ])

  const note = await parseSource(only(sources), now)

  expect(note).toMatchObject({
    body: 'Bake <!-- image: inline -->',
    images: 1,
    inlineImages: ['data:image/png;base64,AAAA'],
  })
})

test('reports an archive it cannot open', async () => {
  const { sources, skipped } = await collectSources([picked('broken.zip', 'not a zip')])

  expect(sources).toEqual([])
  expect(skipped).toEqual([{ path: 'broken.zip', reason: 'unreadable' }])
})

test('reads a Markdown file into a note, dated by the file', async () => {
  const { sources } = await collectSources([
    picked('trip.md', '# Trip plan\n\nPack bags', {
      folderPath: 'export/Travel/trip.md',
      lastModified: Date.UTC(2024, 0, 2),
    }),
  ])

  const note = await parseSource(only(sources), now)

  expect(note).toMatchObject({
    path: 'export/Travel/trip.md',
    notebook: ['Travel'],
    title: 'Trip plan',
    body: 'Pack bags',
    created_at: '2024-01-02T00:00:00.000Z',
    updated_at: '2024-01-02T00:00:00.000Z',
  })
})

test('reads an HTML file exported from Apple Notes into a Markdown note', async () => {
  const { sources } = await collectSources([
    picked('Tarte aux pommes.html', apple, { folderPath: 'notes/Recettes/Tarte aux pommes.html' }),
  ])

  const note = await parseSource(only(sources), now)

  expect(note).toMatchObject({
    notebook: ['Recettes'],
    title: 'Tarte aux pommes',
    created_at: '2023-09-14T08:15:00.000Z',
    updated_at: '2024-02-03T17:40:00.000Z',
    images: 1,
    truncated: false,
  })
  expect(note.body).toContain('- 3 pommes')
  expect(note.body).toContain('<!-- image: Tarte aux pommes.assets/image-1.png -->')
  expect(note.body).not.toContain('# Tarte aux pommes')
})
