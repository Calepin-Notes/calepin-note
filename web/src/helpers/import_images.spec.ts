import { expect, test } from 'vitest'
import { linearGrowth, timeGrowth } from '@calepin/shared/testing'
import { maxImportFileBytes } from './import_files'
import {
  buildImageIndex,
  dataUriFile,
  findImage,
  imageCandidates,
  imageFailures,
  imageKey,
  imageMarkerNames,
  imageMarkers,
  imageMimeType,
  mapImageMarkers,
  markerSlots,
  markerTargets,
  namedImageFile,
  referencedAttachmentId,
  replaceImageMarkers,
  unusedImageIds,
  type IndexedImage,
  type MarkerResult,
} from './import_images'
import { imageMarker } from './import_text'

function indexed(path: string, overrides: Partial<IndexedImage> = {}): IndexedImage {
  return { path, size: 10, file: async () => new File(['x'], path), ...overrides }
}

test('gives the type of an image by its extension', () => {
  expect(imageMimeType('a/photo.PNG')).toBe('image/png')
  expect(imageMimeType('photo.jpeg')).toBe('image/jpeg')
  expect(imageMimeType('drawing.svg')).toBe('image/svg+xml')
  expect(imageMimeType('notes.txt')).toBe('')
  expect(imageMimeType('x.constructor')).toBe('')
  expect(imageMimeType('png')).toBe('')
})

test('names an image file after its path and types the bytes of an archive', async () => {
  const file = namedImageFile(new Uint8Array([1, 2, 3]), 'Pie.assets/image-1.jpg')

  expect([file.name, file.type, file.size]).toEqual(['image-1.jpg', 'image/jpeg', 3])
})

test('keeps the image type the browser gave, else the one of the extension', () => {
  expect(namedImageFile(new File(['x'], 'a.png', { type: 'image/webp' }), 'a.png').type).toBe('image/webp')
  expect(namedImageFile(new File(['x'], 'a.png', { type: 'text/plain' }), 'a.png').type).toBe('image/png')
  expect(namedImageFile(new File(['x'], 'a.heic'), 'a.heic').type).toBe('image/heic')
})

test('keys paths without case, with composed accents and folded dashes', () => {
  expect(imageKey('Photos\\Café--Paris.PNG')).toBe('photos/café-paris.png')
})

test('finds the file of a marker whose name lost a run of dashes', () => {
  const index = buildImageIndex([indexed('a--b.png')])
  const name = /<!-- image: (.*) -->/.exec(imageMarker('a--b.png'))?.[1] ?? ''

  expect(findImage(index, [], name)?.path).toBe('a--b.png')
})

test('keeps the first of two files with the same key', () => {
  const index = buildImageIndex([indexed('A.png'), indexed('a.PNG')])

  expect(index.get('a.png')?.path).toBe('A.png')
})

test('looks next to the note first, then in the folders above it', () => {
  expect(imageCandidates(['export', 'Work'], 'img/a.png')).toEqual([
    'export/work/img/a.png',
    'export/img/a.png',
    'img/a.png',
  ])
})

test('resolves parent folders and refuses to leave the picked files', () => {
  expect(imageCandidates(['export', 'Work'], '../shared/./a.png')).toEqual(['export/shared/a.png'])
  expect(imageCandidates([], '../a.png')).toEqual([])
})

test('tries a name without its query or hash, and a rooted path from the folders above', () => {
  expect(imageCandidates(['Work'], 'a.png?raw=1#top')).toEqual(['work/a.png?raw=1#top', 'work/a.png'])
  expect(imageCandidates(['vault', 'Work'], '/assets/a.png')).toContain('vault/assets/a.png')
  expect(imageCandidates([], '')).toEqual([])
})

test('finds an image relative to the folder of the note', () => {
  const index = buildImageIndex([indexed('export/photo.png'), indexed('export/Work/photo.png')])

  expect(findImage(index, ['export', 'Work'], 'photo.png')?.path).toBe('export/Work/photo.png')
  expect(findImage(index, ['export'], 'Work/PHOTO.png')?.path).toBe('export/Work/photo.png')
  expect(findImage(index, ['export'], 'other.png')).toBeNull()
})

test.each(['photo.png', './photo.png', 'photo.png?raw=1'])(
  'does not take the image of a folder above for the missing neighbour %s',
  (name) => {
    const index = buildImageIndex([indexed('export/photo.png'), indexed('photo.png')])

    expect(findImage(index, ['export', 'Work'], name)).toBeNull()
  }
)

test('does not look above the folder an explicit ../ names', () => {
  const index = buildImageIndex([indexed('shared/a.png')])

  expect(findImage(index, ['export', 'Work'], '../shared/a.png')).toBeNull()
})

const id = '01a2c4c1-b368-70f8-8000-0123456789ab'

test('finds the image of an attachment reference in an archive of the app, whatever its name', () => {
  const index = buildImageIndex([indexed('other.png'), indexed(`backup/attachments/${id}/My cat.webp`)])

  expect(findImage(index, ['backup', 'Work'], `attachment:${id.toUpperCase()}`)?.path).toContain(
    'My cat.webp'
  )
  expect(findImage(index, [], `../../attachments/${id}/renamed.webp`)?.path).toContain('My cat.webp')
  expect(findImage(index, [], 'attachment:01a2c4c1-b368-70f8-8000-000000000000')).toBeNull()
  expect(referencedAttachmentId(`attachment:${id}`)).toBe(id)
  expect(referencedAttachmentId('photo.png')).toBeNull()
})

test('reads a base64 data URI into a typed file', async () => {
  const file = dataUriFile(` data:image/png;base64,${btoa('PNG!')} `)

  expect([file?.name, file?.type, await file?.text()]).toEqual(['image.png', 'image/png', 'PNG!'])
})

test('reads a percent-encoded data URI, and base64 broken over lines', async () => {
  const svg = dataUriFile('data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E')
  const wrapped = dataUriFile(`<data:image/gif;base64,${btoa('GIF89a')}>`.replace('R0lG', 'R0\n lG'))

  expect([svg?.name, svg?.type, await svg?.text()]).toEqual(['image.svg', 'image/svg+xml', '<svg/>'])
  expect([wrapped?.type, await wrapped?.text()]).toEqual(['image/gif', 'GIF89a'])
})

test('keeps the declared type of a data URI that is no image, and refuses what it cannot read', () => {
  expect(dataUriFile('data:text/html;base64,PGI+')?.type).toBe('text/html')
  expect(dataUriFile('data:;base64,AAAA')?.type).toBe('')
  expect(dataUriFile('data:image/png;base64,***')).toBeNull()
  expect(dataUriFile('data:image/png,%E0%A4%A')).toBeNull()
  expect(dataUriFile('photo.png')).toBeNull()
})

test('lists the markers of a body in order, but not those written as code', () => {
  const body = [
    'A <!-- image: a.png --> B <!-- image: inline -->',
    '`<!-- image: code.png -->`',
    '```',
    '<!-- image: fenced.png -->',
    '```',
    '<!-- image: my photo (1).png -->',
    '<!-- a comment -->',
  ].join('\n')

  expect(imageMarkerNames(body)).toEqual(['a.png', 'inline', 'my photo (1).png'])
})

test('gives the alt text a marker keeps with its name', () => {
  const body = `${imageMarker('a.png', 'A "cat"')} <!-- image: b.png -->`

  expect(imageMarkers(body)).toEqual([
    { name: 'a.png', alt: 'A "cat"' },
    { name: 'b.png', alt: '' },
  ])
})

test('replaces the markers a callback answers for, counting them', () => {
  const body = '<!-- image: a.png --> and <!-- image: b.png --> and <!-- image: a.png -->'

  const replaced = mapImageMarkers(body, (name, index) => (name === 'a.png' ? `[${index}]` : null))

  expect(replaced).toBe('[0] and <!-- image: b.png --> and [2]')
})

test('scans hostile text for markers in linear time', () => {
  const openings = { size: 20_000, input: (count: number) => '<!-- image: '.repeat(count) }
  const longName = { size: 100_000, input: (count: number) => `<!-- image: ${'a'.repeat(count)}` }

  expect(timeGrowth({ ...openings, run: imageMarkerNames })).toBeLessThan(linearGrowth)
  expect(timeGrowth({ ...longName, run: imageMarkerNames })).toBeLessThan(linearGrowth)
})

test('gives each marker its picked file, or the reason there is none', () => {
  const photo = indexed('export/photo.png')
  const huge = indexed('export/huge.png', { size: maxImportFileBytes + 1 })
  const cut = indexed('export/cut.png', { tooLarge: true })
  const context = { folders: ['export'], inline: [], index: buildImageIndex([photo, huge, cut]) }

  expect(markerTargets(['photo.png', 'gone.png', 'huge.png', 'cut.png'], context)).toEqual([
    { name: 'photo.png', image: photo },
    { name: 'gone.png', reason: 'missing' },
    { name: 'huge.png', reason: 'too_large' },
    { name: 'cut.png', reason: 'too_large' },
  ])
})

test('gives the inline markers the data URIs of the file, in order', () => {
  const context = { folders: [], inline: ['data:one', 'data:two'], index: buildImageIndex([]) }

  expect(markerTargets(['inline', 'a.png', 'inline'], context)).toEqual([
    { name: 'inline', uri: 'data:one' },
    { name: 'a.png', reason: 'missing' },
    { name: 'inline', uri: 'data:two' },
  ])
})

test('leaves the inline markers when their count no longer matches the file', () => {
  const context = { folders: [], inline: ['data:one', 'data:two'], index: buildImageIndex([]) }

  expect(markerTargets(['inline'], context)).toEqual([{ name: 'inline', reason: 'missing' }])
})

test('replaces markers by name and in order, keeping those without a reference', () => {
  const body =
    'x <!-- image: a.png --> y <!-- image: inline --> z <!-- image: a.png --> <!-- image: c.png -->'

  const replaced = replaceImageMarkers(body, [
    { name: 'a.png', reference: null },
    { name: 'inline', reference: '![image](attachment:1)' },
    { name: 'a.png', reference: '![a](attachment:2)' },
  ])

  expect(replaced).toEqual({
    body: 'x <!-- image: a.png --> y ![image](attachment:1) z ![a](attachment:2) <!-- image: c.png -->',
    used: [1, 2],
  })
})

test('writes nothing for a slot whose marker left the body', () => {
  const replaced = replaceImageMarkers('no marker', [{ name: 'a.png', reference: '![a](attachment:1)' }])

  expect(replaced).toEqual({ body: 'no marker', used: [] })
})

const results: MarkerResult[] = [
  { name: 'a.png', id: 'id-a', reference: '![a](attachment:id-a)' },
  { name: 'b.png', reason: 'unreadable' },
  { name: 'c.png', id: 'id-c', reference: '![c](attachment:id-c)' },
]

test('turns results into slots', () => {
  expect(markerSlots(results)).toEqual([
    { name: 'a.png', reference: '![a](attachment:id-a)' },
    { name: 'b.png', reference: null },
    { name: 'c.png', reference: '![c](attachment:id-c)' },
  ])
})

test('lists the stored images whose reference was not written', () => {
  expect(unusedImageIds(results, [0])).toEqual(['id-c'])
  expect(unusedImageIds(results, [0, 2])).toEqual([])
})

test('reports the images refused and those stored but not written', () => {
  expect(imageFailures('Work/a.md', results, [0])).toEqual([
    { note: 'Work/a.md', name: 'b.png', reason: 'unreadable' },
    { note: 'Work/a.md', name: 'c.png', reason: 'storage' },
  ])
})
