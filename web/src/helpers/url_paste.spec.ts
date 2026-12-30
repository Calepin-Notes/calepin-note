import { expect, test } from 'vitest'
import { maxUrlTitleLength, maxUrlTitleUrlLength } from '@calepin/shared'
import {
  allowsTitleLookup,
  continuesUrl,
  linkDestination,
  linkLabelFromTitle,
  linkMarkdown,
  opensLinkDestination,
  pastedUrlOf,
  standsAloneOnLine,
  standsAsPastedUrl,
} from './url_paste'

test('recognises a paste made of one web address', () => {
  expect(pastedUrlOf('https://example.test/a/b#c')).toBe('https://example.test/a/b#c')
  expect(pastedUrlOf('  HTTP://example.test \n')).toBe('HTTP://example.test')
  expect(pastedUrlOf('https://example.test/a?b=1#c')).toBe('https://example.test/a?b=1#c')
})

test('never looks up an address with a query string, which may be a one-time link', () => {
  expect(allowsTitleLookup('https://example.test/a/b#c')).toBe(true)
  expect(allowsTitleLookup('https://example.test/sign-in?token=abc')).toBe(false)
  expect(allowsTitleLookup('https://example.test/?')).toBe(false)
  expect(allowsTitleLookup('https://example.test/#/confirm?code=1')).toBe(false)
})

test('refuses other schemes, several addresses, text and broken addresses', () => {
  expect(pastedUrlOf('mailto:a@example.test')).toBeNull()
  expect(pastedUrlOf('javascript:alert(1)')).toBeNull()
  expect(pastedUrlOf('ftp://example.test')).toBeNull()
  expect(pastedUrlOf('https://a.test https://b.test')).toBeNull()
  expect(pastedUrlOf('https://a.test\nhttps://b.test')).toBeNull()
  expect(pastedUrlOf('see https://a.test')).toBeNull()
  expect(pastedUrlOf('https://')).toBeNull()
  expect(pastedUrlOf('')).toBeNull()
})

test('refuses an address longer than the server accepts', () => {
  const base = 'https://example.test/'
  expect(pastedUrlOf(base + 'a'.repeat(maxUrlTitleUrlLength - base.length))).not.toBeNull()
  expect(pastedUrlOf(base + 'a'.repeat(maxUrlTitleUrlLength - base.length + 1))).toBeNull()
})

test('makes a one-line trimmed label out of a title', () => {
  expect(linkLabelFromTitle('  Hello \n\t world  ')).toBe('Hello world')
})

test('escapes what would start markup in a label', () => {
  expect(linkLabelFromTitle('a [b] c\\d')).toBe('a \\[b\\] c\\\\d')
  expect(linkLabelFromTitle('![x](https://evil.test/p.png)')).toBe('!\\[x\\](https://evil.test/p.png)')
  expect(linkLabelFromTitle('<img src=x> `code` *bold* $x$')).toBe(
    '\\<img src=x> \\`code\\` \\*bold\\* \\$x\\$'
  )
  expect(linkLabelFromTitle('snake_case – ok')).toBe('snake_case – ok')
})

test('cuts a long title by characters, before escaping', () => {
  expect(linkLabelFromTitle('a'.repeat(maxUrlTitleLength + 50))).toHaveLength(maxUrlTitleLength)
  expect(linkLabelFromTitle('['.repeat(maxUrlTitleLength + 5))).toBe('\\['.repeat(maxUrlTitleLength))
  const emoji = '😀'.repeat(maxUrlTitleLength + 1)
  expect(Array.from(linkLabelFromTitle(emoji) ?? '')).toHaveLength(maxUrlTitleLength)
})

test('has no label for an empty or missing title', () => {
  expect(linkLabelFromTitle('  \n ')).toBeNull()
  expect(linkLabelFromTitle('')).toBeNull()
  expect(linkLabelFromTitle(null)).toBeNull()
  expect(linkLabelFromTitle(undefined)).toBeNull()
})

test('protects a destination whose parentheses would end the link', () => {
  expect(linkDestination('https://example.test/a')).toBe('https://example.test/a')
  expect(linkDestination('https://example.test/a_(b)')).toBe('<https://example.test/a_(b)>')
  expect(linkDestination('https://example.test/a<b>')).toBe('<https://example.test/a%3Cb%3E>')
})

test('writes each format', () => {
  const url = 'https://example.test/a'
  expect(linkMarkdown({ format: 'titled', url, label: 'Example' })).toBe('[Example](https://example.test/a)')
  expect(linkMarkdown({ format: 'bare', url, label: 'Example' })).toBe(url)
  expect(linkMarkdown({ format: 'autolink', url, label: 'Example' })).toBe('<https://example.test/a>')
})

test('an address holding angle brackets cannot close those around it', () => {
  expect(linkMarkdown({ format: 'autolink', url: 'https://example.test/a?b=<c>' })).toBe(
    '<https://example.test/a?b=%3Cc%3E>'
  )
})

test('several closing characters in a row end the address', () => {
  expect(
    [').', '),', '"),', '».', '?!', '...', ')).', ']).', '].'].every((after) => standsAsPastedUrl('', after))
  ).toBe(true)
  expect(standsAsPastedUrl('(see ', '). Next')).toBe(true)
  expect(standsAsPastedUrl('(see [', ']): there')).toBe(true)
  expect(standsAsPastedUrl('', ').x')).toBe(false)
  expect(standsAsPastedUrl('', '.)/more')).toBe(false)
})

test('the label of a reference definition is never titled', () => {
  expect(standsAsPastedUrl('[', ']: x')).toBe(false)
  expect(standsAsPastedUrl('[', ']:')).toBe(false)
  expect(standsAsPastedUrl('[', '.]: x')).toBe(false)
  expect(standsAsPastedUrl('[', ']:. x')).toBe(false)
})

test('a titled link without a label reads as the bare address', () => {
  const url = 'https://example.test/a'
  expect(linkMarkdown({ format: 'titled', url })).toBe(url)
  expect(linkMarkdown({ format: 'titled', url, label: null })).toBe(url)
})

test('tells the characters that extend an address from those that follow it', () => {
  expect(['a', 'é', '7', '/', '#', '-', '='].every(continuesUrl)).toBe(true)
  expect([' ', '\n', '.', ',', ')', '!', ''].some(continuesUrl)).toBe(false)
})

test('sees a link destination being written before the cursor', () => {
  expect(opensLinkDestination('see [docs](')).toBe(true)
  expect(opensLinkDestination('see [docs](<')).toBe(true)
  expect(opensLinkDestination('![alt](')).toBe(true)
  expect(opensLinkDestination('<')).toBe(true)
  expect(opensLinkDestination('[ref]: ')).toBe(true)
  expect(opensLinkDestination('<a href="')).toBe(true)
  expect(opensLinkDestination('<a href=')).toBe(true)
})

test('sees no destination in ordinary text', () => {
  expect(opensLinkDestination('')).toBe(false)
  expect(opensLinkDestination('see ')).toBe(false)
  expect(opensLinkDestination('- ')).toBe(false)
  expect(opensLinkDestination('(see ')).toBe(false)
  expect(opensLinkDestination('text [ref]: ')).toBe(false)
})

test('tells a line made of list or quote markers from a line with text', () => {
  expect(['', '   ', '- ', '> ', '> - ', '1. ', '  * '].every(standsAloneOnLine)).toBe(true)
  expect(['see ', '- [ ] ', '# ', '| a |', '- x'].some(standsAloneOnLine)).toBe(false)
})

test('escapes the pipe of a title, which would end a table cell', () => {
  expect(linkLabelFromTitle('Docs | Example')).toBe('Docs \\| Example')
  expect(linkMarkdown({ format: 'titled', url: 'https://example.test/a', label: 'Docs \\| Example' })).toBe(
    '[Docs \\| Example](https://example.test/a)'
  )
})

test('an address between spaces, line ends or opening and closing punctuation stands as pasted', () => {
  expect(standsAsPastedUrl('', '')).toBe(true)
  expect(standsAsPastedUrl('see ', ' is nice')).toBe(true)
  expect(standsAsPastedUrl('- ', '')).toBe(true)
  expect(standsAsPastedUrl('| ', ' |')).toBe(true)
  expect(['(', '[', '«', 'see\t'].every((before) => standsAsPastedUrl(before, ''))).toBe(true)
  expect(
    ['.', ',', ';', ':', '!', '?', ')', ']', '"', "'", '»'].every((after) => standsAsPastedUrl('', after))
  ).toBe(true)
  expect(standsAsPastedUrl('(see ', ') and')).toBe(true)
  expect(standsAsPastedUrl('', '. Next')).toBe(true)
})

test('text that goes on with the address after it refuses the titled link', () => {
  expect(standsAsPastedUrl('', '?id=3')).toBe(false)
  expect(standsAsPastedUrl('', '.html')).toBe(false)
  expect(standsAsPastedUrl('', ':8080')).toBe(false)
  expect(standsAsPastedUrl('', ',a')).toBe(false)
  expect(standsAsPastedUrl('', ';a')).toBe(false)
  expect(standsAsPastedUrl('', '!x')).toBe(false)
  expect(standsAsPastedUrl('', '(1)')).toBe(false)
  expect(standsAsPastedUrl('', ')x')).toBe(false)
  expect(standsAsPastedUrl('', '/more')).toBe(false)
  expect(standsAsPastedUrl('', 'x')).toBe(false)
})

test('markup around the address refuses the titled link', () => {
  // `![Title](url)` would be an image, `][Title](url)` a broken reference.
  expect(standsAsPastedUrl('!', '')).toBe(false)
  expect(standsAsPastedUrl('see !', '')).toBe(false)
  expect(standsAsPastedUrl('[text]', '')).toBe(false)
  expect(standsAsPastedUrl('<', '>')).toBe(false)
  expect(standsAsPastedUrl('[text](', ')')).toBe(false)
  expect(standsAsPastedUrl('[', '](other)')).toBe(false)
  expect(standsAsPastedUrl('[', '][ref]')).toBe(false)
  expect(standsAsPastedUrl('[', ']: note')).toBe(false)
  expect(standsAsPastedUrl('x', '')).toBe(false)
  expect(standsAsPastedUrl('<a href="', '"')).toBe(false)
  expect(standsAsPastedUrl("'", "'")).toBe(false)
  expect(standsAsPastedUrl('[ref]: ', '')).toBe(false)
  expect(standsAsPastedUrl('href=', '')).toBe(false)
})
