import { expect, test } from 'vitest'
import { linearGrowth, timeGrowth } from '@calepin/shared/testing'
import {
  codeSegments,
  decodeText,
  fencedSegments,
  imageMarker,
  imagePlaceholder,
  isDataSource,
  isRemoteSource,
  leadingHeading,
  markdownAlt,
  markdownListItem,
  oneLine,
  readImageMarker,
  restoreImageMarkers,
  splitKeywords,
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

test('keeps the alt text in the marker, whatever it holds', () => {
  const alt = `A "big" <cat> & a dog -- at \`home\` --> &quot;`

  const marker = imageMarker('a.png', alt)

  expect(marker).toMatch(/^<!-- image: a\.png alt="[^"<>`]*" -->$/)
  expect(marker.slice(4, -3)).not.toContain('--')
  expect(readImageMarker(marker.slice('<!-- image: '.length, -' -->'.length))).toEqual({ name: 'a.png', alt })
})

test('reads the markers of earlier imports, which have no alt text', () => {
  expect(readImageMarker('Pie.assets/my photo.png')).toEqual({ name: 'Pie.assets/my photo.png', alt: '' })
})

test('writes the alt text of an HTML image so that it stays one in Markdown', () => {
  expect(markdownAlt(' A [big]\n cat | `dog` ')).toBe("A (big) cat \\| 'dog'")
})

test('reads the alt text of an HTML image written in Markdown, whatever its quotes', () => {
  const alts = ['<img src=a.png alt=cat>', "<img alt='a cat' src=a.png>", '<img data-alt="no" src="a.png">']

  expect(alts.map((tag) => stripLocalImages(tag).body)).toEqual([
    '<!-- image: a.png alt="cat" -->',
    '<!-- image: a.png alt="a cat" -->',
    '<!-- image: a.png -->',
  ])
})

test('replaces local images by markers and counts them', () => {
  const markdown = [
    'Before ![photo](images/a.png "A title") after',
    '![](<my file.jpg>)',
    '<img alt="x" src="data:image/png;base64,AAAA" width="10">',
  ].join('\n')

  expect(stripLocalImages(markdown)).toEqual({
    body: [
      'Before <!-- image: images/a.png alt="photo" --> after',
      '<!-- image: my file.jpg -->',
      '<!-- image: inline alt="x" -->',
    ].join('\n'),
    images: 3,
    inline: ['data:image/png;base64,AAAA'],
  })
})

test('keeps images on the web', () => {
  const markdown = '![logo](https://example.test/logo.png) <img src="http://example.test/a.gif">'

  expect(stripLocalImages(markdown)).toEqual({ body: markdown, images: 0, inline: [] })
})

test('leaves fenced code blocks untouched', () => {
  const markdown = 'Text\n\n```md\n![sample](local.png)\n```\n\n![real](local.png)\n'

  const stripped = stripLocalImages(markdown)

  expect(stripped.images).toBe(1)
  expect(stripped.body).toBe(
    'Text\n\n```md\n![sample](local.png)\n```\n\n<!-- image: local.png alt="real" -->\n'
  )
})

test('keeps a trailing # that belongs to the title', () => {
  expect(leadingHeading('# Notes on C#\n\ntext')).toEqual({ title: 'Notes on C#', rest: 'text' })
  expect(leadingHeading('# Title ##\ntext')).toEqual({ title: 'Title', rest: 'text' })
  expect(leadingHeading('\n\n#   Spaced   \r\n\r\ntext')).toEqual({ title: 'Spaced', rest: 'text' })
  expect(leadingHeading('## Second level\ntext')).toBeNull()
  expect(leadingHeading('#\ntext')).toBeNull()
})

test('reads a heading with a long run of spaces in linear time', () => {
  const heading = (spaces: number) => `# a${' '.repeat(spaces)}b\n\ntext`

  expect(timeGrowth({ size: 100_000, input: heading, run: leadingHeading })).toBeLessThan(linearGrowth)
  expect(leadingHeading(heading(10_000))?.rest).toBe('text')
})

test.each(['```js\nx\n', '![a', '<img '])('strips images in linear time on a text full of %j', (text) => {
  const input = (count: number) => text.repeat(count)

  expect(timeGrowth({ size: 20_000, input, run: stripLocalImages })).toBeLessThan(linearGrowth)
})

test('leaves an unclosed fenced block and tilde fences untouched', () => {
  const unclosed = 'Text\n```\n![a](a.png)\n'
  const tildes = '~~~\n![a](a.png)\n```\n![b](b.png)\n~~~\n![c](c.png)'

  expect(stripLocalImages(unclosed)).toEqual({ body: unclosed, images: 0, inline: [] })
  expect(stripLocalImages(tildes)).toEqual({
    body: '~~~\n![a](a.png)\n```\n![b](b.png)\n~~~\n<!-- image: c.png alt="c" -->',
    images: 1,
    inline: [],
  })
})

test('leaves a shorter fence shown inside a longer one untouched', () => {
  const markdown = '````md\n```\n![a](b.png)\n```\n![c](d.png)\n````\n'

  expect(stripLocalImages(markdown)).toEqual({ body: markdown, images: 0, inline: [] })
  expect(stripLocalImages(`${markdown}![real](e.png)`)).toEqual({
    body: `${markdown}<!-- image: e.png alt="real" -->`,
    images: 1,
    inline: [],
  })
})

test('a fence with an info string does not close a block', () => {
  const markdown = '```\n```js\n![a](b.png)\n```\n'

  expect(stripLocalImages(markdown)).toEqual({ body: markdown, images: 0, inline: [] })
})

test('closes a fenced block written with Windows line endings', () => {
  expect(stripLocalImages('```\r\n![a](a.png)\r\n```\r\n![b](b.png)\r\n').body).toBe(
    '```\r\n![a](a.png)\r\n```\r\n<!-- image: b.png alt="b" -->\r\n'
  )
})

test('leaves images written in inline code untouched', () => {
  const markdown = 'Write `<img src="a.png">` or `![a](a.png)`, then ![b](b.png)'

  expect(stripLocalImages(markdown)).toEqual({
    body: 'Write `<img src="a.png">` or `![a](a.png)`, then <!-- image: b.png alt="b" -->',
    images: 1,
    inline: [],
  })
})

test('keeps the data of inline images in the order of the text, Markdown and HTML mixed', () => {
  const markdown = [
    '<img src="data:image/png;base64,ONE">',
    '![two](data:image/jpeg;base64,TWO)',
    '![file](a.png)',
    "<img src='data:image/gif;base64,THREE'>",
  ].join('\n')

  expect(stripLocalImages(markdown).inline).toEqual([
    'data:image/png;base64,ONE',
    'data:image/jpeg;base64,TWO',
    'data:image/gif;base64,THREE',
  ])
})

test('tells a data URI from a path', () => {
  expect(isDataSource('data:image/png;base64,AAAA')).toBe(true)
  expect(isDataSource(' <DATA:image/png;base64,AAAA>')).toBe(true)
  expect(isDataSource('data/photo.png')).toBe(false)
})

test('cuts Markdown into prose and code, fenced or inline', () => {
  expect(codeSegments('a `b` c\n```\nd\n```\ne')).toEqual([
    { text: 'a ', code: false },
    { text: '`b`', code: true },
    { text: ' c\n', code: false },
    { text: '```\nd\n```\n', code: true },
    { text: 'e', code: false },
  ])
})

test('splits Markdown into prose and fenced code', () => {
  expect(fencedSegments('a\n```\ncode\n```\nb')).toEqual([
    { text: 'a\n', code: false },
    { text: '```\ncode\n```\n', code: true },
    { text: 'b', code: false },
  ])
  expect(fencedSegments('')).toEqual([])
})

test('puts text on one line', () => {
  expect(oneLine('  Apple\n\t pie  ')).toBe('Apple pie')
  expect(oneLine(null)).toBe('')
})

test('splits keywords on commas', () => {
  expect(splitKeywords(' recipes, , dessert ')).toEqual(['recipes', 'dessert'])
  expect(splitKeywords(undefined)).toEqual([])
})

test('puts image markers back at their placeholders', () => {
  const text = `Before ${imagePlaceholder(1)} between ${imagePlaceholder(0)} after ${imagePlaceholder(7)}`

  expect(restoreImageMarkers(text, ['<!-- a -->', '<!-- b -->'])).toBe(
    'Before <!-- b --> between <!-- a --> after '
  )
})

test('writes a list item with one space after its marker', () => {
  expect(markdownListItem({ content: '\nFlour\n', prefix: '- ', followed: true })).toBe('- Flour\n')
  expect(markdownListItem({ content: 'Flour', prefix: '- ', followed: true })).toBe('- Flour\n')
  expect(markdownListItem({ content: 'Flour', prefix: '- ', followed: false })).toBe('- Flour')
  expect(markdownListItem({ content: '[x]   Done', prefix: '- ', followed: false })).toBe('- [x] Done')
})

test('indents the continuation lines of a list item under its text', () => {
  expect(markdownListItem({ content: 'Step\n\nDetail', prefix: '10. ', followed: false })).toBe(
    '10. Step\n\n    Detail'
  )
})
