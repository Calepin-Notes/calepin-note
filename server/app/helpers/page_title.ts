import { maxUrlTitleLength } from '@calepin/shared'

const htmlMediaTypes = ['text/html', 'application/xhtml+xml']

/** Whether a `Content-Type` header announces an HTML document. */
export function isHtmlContentType(contentType: string | undefined): boolean {
  const mediaType = (contentType ?? '').split(';')[0].trim().toLowerCase()
  return htmlMediaTypes.includes(mediaType)
}

/** Charset parameter of a `Content-Type` header, lower-cased, or `null`. */
export function charsetFromContentType(contentType: string | undefined): string | null {
  const match = /;\s*charset\s*=\s*["']?([\w.:-]+)/i.exec(contentType ?? '')
  return match ? match[1].toLowerCase() : null
}

/** Bytes scanned for a `<meta charset>` declaration (HTML asks for 1 024). */
const metaScanBytes = 1024

/**
 * Charset declared by a `<meta charset="…">` or `<meta http-equiv … content=
 * "…; charset=…">` tag near the top of the document, lower-cased, or `null`.
 */
export function charsetFromMeta(bytes: Uint8Array): string | null {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, metaScanBytes))
  const match = /<meta\s[^>]*?charset\s*=\s*["']?\s*([\w.:-]+)/i.exec(head)
  return match ? match[1].toLowerCase() : null
}

function decoderFor(label: string | null): TextDecoder {
  try {
    return new TextDecoder(label ?? 'utf-8')
  } catch {
    // Unknown label: UTF-8 is what most of the web serves.
    return new TextDecoder('utf-8')
  }
}

/**
 * Decodes the bytes of an HTML document with the charset of its
 * `Content-Type` header, else of its `<meta>` declaration, else UTF-8.
 * Invalid sequences become U+FFFD: it never throws.
 */
export function decodeHtml(bytes: Uint8Array, contentType: string | undefined): string {
  const label = charsetFromContentType(contentType) ?? charsetFromMeta(bytes)
  return decoderFor(label).decode(bytes)
}

const namedEntities: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00A0',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  middot: '·',
  bull: '•',
  copy: '©',
  reg: '®',
  trade: '™',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  agrave: 'à',
  acirc: 'â',
  ccedil: 'ç',
  ocirc: 'ô',
  ugrave: 'ù',
  ucirc: 'û',
  icirc: 'î',
  iuml: 'ï',
  euml: 'ë',
  oelig: 'œ',
  euro: '€',
}

const replacementCharacter = '�'

function characterFromCodePoint(codePoint: number): string {
  const isSurrogate = codePoint >= 0xd800 && codePoint <= 0xdfff
  const isValid = codePoint > 0 && codePoint <= 0x10ffff && !isSurrogate
  return isValid ? String.fromCodePoint(codePoint) : replacementCharacter
}

/**
 * Decodes the HTML character references of a text: decimal (`&#233;`),
 * hexadecimal (`&#xE9;`) and the common named ones (`&amp;`, `&eacute;`…).
 * Names are case-sensitive, as in HTML; unknown ones are left as written. Decoded once: `&amp;lt;` gives `&lt;`.
 */
export function decodeHtmlEntities(text: string): string {
  return text.replace(
    /&(?:#x([0-9a-f]{1,8})|#(\d{1,8})|([a-z]{2,8}));/gi,
    (match, hex, decimal, name) => {
      if (hex) {
        return characterFromCodePoint(Number.parseInt(hex, 16))
      }
      if (decimal) {
        return characterFromCodePoint(Number.parseInt(decimal, 10))
      }
      return namedEntities[name] ?? match
    }
  )
}

/**
 * Cuts a text to `maxLength` UTF-16 units without leaving half of a
 * surrogate pair at the end.
 */
export function truncateText(text: string, maxLength: number): string {
  const cut = text.slice(0, maxLength)
  const endsInsidePair = /[\uD800-\uDBFF]$/.test(cut) && text.length > cut.length
  return endsInsidePair ? cut.slice(0, -1) : cut
}

/**
 * Title of an HTML document: the text of its first `<title>` element,
 * entities decoded, control characters and runs of whitespace turned into
 * one space, trimmed and cut to `maxUrlTitleLength`. `null` when the
 * document has no title or an empty one.
 */
export function extractTitle(html: string): string | null {
  const match = /<title(?:\s[^>]*)?>([\s\S]*?)<\/title\s*>/i.exec(html)
  if (!match) {
    return null
  }
  const text = decodeHtmlEntities(match[1])
    // eslint-disable-next-line no-control-regex -- control characters are what is removed
    .replace(/[\s\u0000-\u001F\u007F-\u009F]+/g, ' ')
    .trim()
  const title = truncateText(text, maxUrlTitleLength).trim()
  return title === '' ? null : title
}

/**
 * Whether a `Content-Encoding` header leaves the body as it is. The fetch
 * asks for `identity`; a compressed answer is not read (no decompression of
 * untrusted data on the server).
 */
export function isIdentityEncoding(contentEncoding: string | undefined): boolean {
  const encoding = (contentEncoding ?? '').trim().toLowerCase()
  return encoding === '' || encoding === 'identity'
}
