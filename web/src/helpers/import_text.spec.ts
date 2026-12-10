import { expect, test } from 'vitest'
import {
  decodeText,
  imageMarker,
  isRemoteSource,
  leadingHeading,
  stripLocalImages,
  stripNul,
} from './import_text'

test('decodes UTF-8 and drops its byte order mark', () => {
  const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('Été 🎉')])

  expect(decodeText(bytes)).toBe('Été 🎉')
})

test('decodes UTF-16 from its byte order mark', () => {
  const bytes = new Uint8Array([0xff, 0xfe, 0x48, 0x00, 0x69, 0x00])

  expect(decodeText(bytes)).toBe('Hi')
})

test('falls back to Windows-1252 when the bytes are not UTF-8', () => {
  const bytes = new Uint8Array([0x45, 0x74, 0xe9, 0x20, 0x93, 0x6f, 0x6b, 0x94])

  expect(decodeText(bytes)).toBe('Eté “ok”')
})

test('removes NUL characters', () => {
  expect(stripNul('a\0b\0')).toBe('ab')
})

test('takes a leading level 1 heading as the title', () => {
  expect(leadingHeading('# Groceries #\n\n\n- milk\n')).toEqual({ title: 'Groceries', rest: '- milk\n' })
})

test('finds no title without a leading level 1 heading', () => {
  expect(leadingHeading('## Section\n\n# Later')).toBeNull()
  expect(leadingHeading('#hashtag')).toBeNull()
  expect(leadingHeading('')).toBeNull()
})

test('tells web images from local ones', () => {
  expect(isRemoteSource('https://example.test/a.png')).toBe(true)
  expect(isRemoteSource('//example.test/a.png')).toBe(true)
  expect(isRemoteSource('images/a.png')).toBe(false)
  expect(isRemoteSource('data:image/png;base64,AAAA')).toBe(false)
})

test('names the file in the marker of a removed image', () => {
  expect(imageMarker('Pie.assets/my%20photo.png')).toBe('<!-- image: Pie.assets/my photo.png -->')
  expect(imageMarker('data:image/png;base64,AAAA')).toBe('<!-- image: inline -->')
})

test('keeps a marker from closing its own comment', () => {
  expect(imageMarker('a-->b.png')).toBe('<!-- image: a- b.png -->')
})

test('replaces local images by markers and counts them', () => {
  const markdown = [
    'Before ![photo](images/a.png "A title") after',
    '![](<my file.jpg>)',
    '<img alt="x" src="data:image/png;base64,AAAA" width="10">',
  ].join('\n')

  expect(stripLocalImages(markdown)).toEqual({
    body: [
      'Before <!-- image: images/a.png --> after',
      '<!-- image: my file.jpg -->',
      '<!-- image: inline -->',
    ].join('\n'),
    images: 3,
  })
})

test('keeps images on the web', () => {
  const markdown = '![logo](https://example.test/logo.png) <img src="http://example.test/a.gif">'

  expect(stripLocalImages(markdown)).toEqual({ body: markdown, images: 0 })
})

test('leaves fenced code blocks untouched', () => {
  const markdown = 'Text\n\n```md\n![sample](local.png)\n```\n\n![real](local.png)\n'

  const stripped = stripLocalImages(markdown)

  expect(stripped.images).toBe(1)
  expect(stripped.body).toBe('Text\n\n```md\n![sample](local.png)\n```\n\n<!-- image: local.png -->\n')
})
