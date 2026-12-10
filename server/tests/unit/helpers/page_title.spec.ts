import { test } from '@japa/runner'
import { maxUrlTitleLength } from '@calepin/shared'
import {
  charsetFromContentType,
  charsetFromMeta,
  decodeHtml,
  decodeHtmlEntities,
  extractTitle,
  isHtmlContentType,
  isIdentityEncoding,
  truncateText,
} from '#helpers/page_title'

const bytes = (text: string) => new TextEncoder().encode(text)

test.group('helpers / page_title / content type', () => {
  test('recognises HTML media types', ({ assert }) => {
    assert.isTrue(isHtmlContentType('text/html'))
    assert.isTrue(isHtmlContentType('Text/HTML; charset=utf-8'))
    assert.isTrue(isHtmlContentType('application/xhtml+xml'))
  })

  test('refuses other media types and a missing header', ({ assert }) => {
    assert.isFalse(isHtmlContentType('application/json'))
    assert.isFalse(isHtmlContentType('text/plain; charset=utf-8'))
    assert.isFalse(isHtmlContentType('image/svg+xml'))
    assert.isFalse(isHtmlContentType('text/htmlx'))
    assert.isFalse(isHtmlContentType(''))
    assert.isFalse(isHtmlContentType(undefined))
  })

  test('reads the charset parameter', ({ assert }) => {
    assert.equal(charsetFromContentType('text/html; charset=ISO-8859-1'), 'iso-8859-1')
    assert.equal(charsetFromContentType('text/html;charset="utf-8"'), 'utf-8')
    assert.equal(
      charsetFromContentType('text/html; boundary=x; charset = windows-1252'),
      'windows-1252'
    )
  })

  test('answers null without a charset parameter', ({ assert }) => {
    assert.isNull(charsetFromContentType('text/html'))
    assert.isNull(charsetFromContentType(undefined))
  })

  test('tells an identity body from a compressed one', ({ assert }) => {
    assert.isTrue(isIdentityEncoding(undefined))
    assert.isTrue(isIdentityEncoding(''))
    assert.isTrue(isIdentityEncoding('Identity'))
    assert.isFalse(isIdentityEncoding('gzip'))
    assert.isFalse(isIdentityEncoding('br'))
  })
})

test.group('helpers / page_title / charset', () => {
  test('reads a meta charset declaration', ({ assert }) => {
    assert.equal(charsetFromMeta(bytes('<html><head><meta charset="ISO-8859-1">')), 'iso-8859-1')
    assert.equal(charsetFromMeta(bytes("<META CHARSET='utf-8'>")), 'utf-8')
    assert.equal(charsetFromMeta(bytes('<meta charset=latin1>')), 'latin1')
  })

  test('reads a meta http-equiv declaration', ({ assert }) => {
    const html = '<meta http-equiv="Content-Type" content="text/html; charset=windows-1252">'

    assert.equal(charsetFromMeta(bytes(html)), 'windows-1252')
  })

  test('answers null without a declaration', ({ assert }) => {
    assert.isNull(charsetFromMeta(bytes('<html><head><title>x</title>')))
    assert.isNull(charsetFromMeta(new Uint8Array()))
  })

  test('ignores a declaration beyond the first 1024 bytes', ({ assert }) => {
    assert.isNull(charsetFromMeta(bytes(`${' '.repeat(1024)}<meta charset="latin1">`)))
  })

  test('decodes UTF-8 by default', ({ assert }) => {
    assert.equal(decodeHtml(bytes('<title>Café ☕</title>'), 'text/html'), '<title>Café ☕</title>')
  })

  test('decodes latin1 announced by the header', ({ assert }) => {
    const latin1 = Buffer.from('<title>Café</title>', 'latin1')

    assert.equal(decodeHtml(latin1, 'text/html; charset=iso-8859-1'), '<title>Café</title>')
  })

  test('decodes latin1 announced by a meta tag', ({ assert }) => {
    const latin1 = Buffer.from('<meta charset="latin1"><title>Café</title>', 'latin1')

    assert.equal(decodeHtml(latin1, 'text/html'), '<meta charset="latin1"><title>Café</title>')
  })

  test('prefers the header over the meta tag', ({ assert }) => {
    const utf8 = bytes('<meta charset="latin1"><title>Café</title>')

    assert.include(decodeHtml(utf8, 'text/html; charset=utf-8'), 'Café')
  })

  test('falls back to UTF-8 for an unknown charset', ({ assert }) => {
    assert.equal(decodeHtml(bytes('Café'), 'text/html; charset=klingon-8'), 'Café')
  })

  test('replaces invalid sequences instead of throwing', ({ assert }) => {
    assert.equal(decodeHtml(new Uint8Array([0x41, 0xff, 0x42]), 'text/html'), 'A�B')
  })
})

test.group('helpers / page_title / decodeHtmlEntities', () => {
  test('decodes the basic named entities', ({ assert }) => {
    assert.equal(decodeHtmlEntities('&lt;a&gt; &amp; &quot;b&quot; &apos;c&apos;'), `<a> & "b" 'c'`)
  })

  test('decodes common typographic and accented entities', ({ assert }) => {
    assert.equal(
      decodeHtmlEntities('&laquo;&nbsp;&eacute;t&eacute;&nbsp;&raquo; &mdash; &hellip;'),
      '«\u00A0été\u00A0» — …'
    )
  })

  test('decodes decimal and hexadecimal references', ({ assert }) => {
    assert.equal(decodeHtmlEntities('&#233;&#xE9;&#Xe9;&#128512;&#x1F600;'), 'ééé😀😀')
  })

  test('replaces invalid code points', ({ assert }) => {
    assert.equal(decodeHtmlEntities('&#0;&#xD800;&#x110000;'), '���')
  })

  test('leaves unknown names and bare ampersands as written', ({ assert }) => {
    assert.equal(decodeHtmlEntities('Tom & Jerry &unknown; &amp'), 'Tom & Jerry &unknown; &amp')
    assert.equal(decodeHtmlEntities('&Eacute;'), '&Eacute;')
  })

  test('decodes only once', ({ assert }) => {
    assert.equal(decodeHtmlEntities('&amp;lt;'), '&lt;')
  })
})

test.group('helpers / page_title / truncateText', () => {
  test('keeps a short text', ({ assert }) => {
    assert.equal(truncateText('abc', 5), 'abc')
  })

  test('cuts a long text', ({ assert }) => {
    assert.equal(truncateText('abcdef', 3), 'abc')
  })

  test('does not cut a surrogate pair in two', ({ assert }) => {
    assert.equal(truncateText('ab😀cd', 3), 'ab')
    assert.equal(truncateText('ab😀cd', 4), 'ab😀')
  })
})

test.group('helpers / page_title / extractTitle', () => {
  test('reads the title of a document', ({ assert }) => {
    const html = '<!doctype html><html><head><title>Hello world</title></head><body></body></html>'

    assert.equal(extractTitle(html), 'Hello world')
  })

  test('is case-insensitive and accepts attributes', ({ assert }) => {
    assert.equal(extractTitle('<TITLE data-x="1" lang=fr>Bonjour</TITLE >'), 'Bonjour')
  })

  test('keeps the first title only', ({ assert }) => {
    assert.equal(extractTitle('<title>First</title><svg><title>Second</title></svg>'), 'First')
  })

  test('does not take another element for a title', ({ assert }) => {
    assert.isNull(extractTitle('<titlebar>Nope</titlebar>'))
  })

  test('decodes entities', ({ assert }) => {
    assert.equal(
      extractTitle('<title>Tom &amp; Jerry &#8211; &lt;b&gt;</title>'),
      'Tom & Jerry – <b>'
    )
  })

  test('collapses whitespace, non-breaking spaces and control characters', ({ assert }) => {
    assert.equal(
      extractTitle('<title>\n  A\t\tB&nbsp;&#10;C\u0000D\u0085E \n</title>'),
      'A B C D E'
    )
  })

  test('cuts a long title to the shared maximum', ({ assert }) => {
    const title = extractTitle(`<title>${'a'.repeat(maxUrlTitleLength + 50)}</title>`)

    assert.lengthOf(title ?? '', maxUrlTitleLength)
  })

  test('leaves no trailing space after the cut', ({ assert }) => {
    const title = extractTitle(`<title>${'a'.repeat(maxUrlTitleLength - 1)} b</title>`)

    assert.equal(title, 'a'.repeat(maxUrlTitleLength - 1))
  })

  test('answers null without a title', ({ assert }) => {
    assert.isNull(extractTitle('<html><head></head><body><h1>Hi</h1></body></html>'))
    assert.isNull(extractTitle(''))
  })

  test('answers null for an empty or blank title', ({ assert }) => {
    assert.isNull(extractTitle('<title></title>'))
    assert.isNull(extractTitle('<title> \n &nbsp; </title>'))
  })

  test('answers null for a title that never closes', ({ assert }) => {
    assert.isNull(extractTitle('<title>Cut by the size cap'))
  })
})
