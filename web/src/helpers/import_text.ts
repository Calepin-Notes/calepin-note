/**
 * Text of imported files (SPEC §8.8): decoding, and the clean-up of what
 * the app cannot store yet (local images, see `imageMarker`).
 */

function hasPrefix(bytes: Uint8Array, prefix: readonly number[]): boolean {
  return prefix.every((byte, index) => bytes[index] === byte)
}

function utf16Label(bytes: Uint8Array): string | null {
  if (hasPrefix(bytes, [0xff, 0xfe])) return 'utf-16le'
  return hasPrefix(bytes, [0xfe, 0xff]) ? 'utf-16be' : null
}

/**
 * Text of a file: UTF-16 when it starts with that byte order mark, UTF-8
 * otherwise, and Windows-1252 when the bytes are not valid UTF-8 (old
 * exports). The byte order mark is dropped.
 */
export function decodeText(bytes: Uint8Array): string {
  const utf16 = utf16Label(bytes)
  if (utf16) return new TextDecoder(utf16).decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/** Without NUL characters, which the server refuses in any text field. */
export function stripNul(text: string): string {
  return text.replaceAll('\0', '')
}

const headingLine = /^\s*#[ \t]+(.+?)[ \t]*#*[ \t]*(?:\r?\n|$)/

/**
 * A level 1 heading opening the text, and the text after it (leading blank
 * lines removed): the title of a note file that names none.
 */
export function leadingHeading(markdown: string): { title: string; rest: string } | null {
  const match = headingLine.exec(markdown)
  const title = match?.[1]?.trim()
  if (!match || !title) return null
  return { title, rest: markdown.slice(match[0].length).replace(/^(?:[ \t]*\r?\n)+/, '') }
}

/** Whether an image source is fetched from the web (kept as it is). */
export function isRemoteSource(source: string): boolean {
  return /^(?:https?:)?\/\//i.test(source.trim())
}

function decoded(source: string): string {
  try {
    return decodeURIComponent(source)
  } catch {
    return source
  }
}

/**
 * Comment left where a local image was: invisible in the preview, it lets
 * a later import of images put them back at their place (attachments are
 * not stored yet). Names the file as referenced, or `inline` for a `data:`
 * image.
 */
export function imageMarker(source: string): string {
  const trimmed = source.trim().replace(/^<|>$/g, '')
  const name = /^data:/i.test(trimmed) ? 'inline' : decoded(trimmed.replace(/^file:\/\//i, ''))
  return `<!-- image: ${name
    .replace(/-{2,}/g, '-')
    .replace(/[<>\r\n]/g, ' ')
    .trim()} -->`
}

const fencedBlock = /(^(?:```|~~~)[\s\S]*?^(?:```|~~~)[ \t]*$)/m
const markdownImage = /!\[[^\]]*\]\(\s*(<[^>]*>|[^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g
const htmlImage = /<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi

interface Stripped {
  body: string
  images: number
}

function stripFrom(text: string): Stripped {
  let images = 0
  const replace = (match: string, source: string) => {
    if (isRemoteSource(source.replace(/^</, ''))) return match
    images += 1
    return imageMarker(source)
  }
  const body = text
    .replace(markdownImage, (match, source: string) => replace(match, source))
    .replace(htmlImage, (match, a?: string, b?: string, c?: string) => replace(match, a ?? b ?? c ?? ''))
  return { body, images }
}

/**
 * Markdown without its local images (relative paths, `file:` and `data:`
 * sources), each replaced by `imageMarker`; images on the web are kept.
 * Fenced code blocks are left untouched.
 */
export function stripLocalImages(markdown: string): Stripped {
  const parts = markdown.split(fencedBlock).map((part, index) => {
    return index % 2 === 1 ? { body: part, images: 0 } : stripFrom(part)
  })
  return {
    body: parts.map((part) => part.body).join(''),
    images: parts.reduce((sum, part) => sum + part.images, 0),
  }
}
