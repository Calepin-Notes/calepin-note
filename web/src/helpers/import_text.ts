import { fencedLines } from '@calepin/shared'

/**
 * Text of imported files (SPEC §8.8): decoding, and local images set apart
 * (see `imageMarker`) until they are attached to the note.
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

/**
 * Title of an ATX heading without its closing run of `#`, which only closes
 * the heading after a space (`# Title ##`, but `# Notes on C#` keeps its `#`).
 */
function withoutClosingHashes(title: string): string {
  const end = title.length - (/#+$/.exec(title)?.[0].length ?? 0)
  if (end === title.length) return title
  if (end === 0) return ''
  return /[ \t]/.test(title.charAt(end - 1)) ? title.slice(0, end).trimEnd() : title
}

/**
 * A level 1 heading opening the text, and the text after it (leading blank
 * lines removed): the title of a note file that names none. Reads the first
 * line by index: a pattern over the whole text would backtrack on long lines.
 */
export function leadingHeading(markdown: string): { title: string; rest: string } | null {
  const start = markdown.search(/\S/)
  if (start < 0) return null
  const newline = markdown.indexOf('\n', start)
  const end = newline < 0 ? markdown.length : newline
  const line = markdown.slice(start, end).trimEnd()
  if (!/^#[ \t]/.test(line)) return null
  const title = withoutClosingHashes(line.slice(1).trim())
  if (!title) return null
  return { title, rest: markdown.slice(end + 1).replace(/^(?:[ \t]*\r?\n)+/, '') }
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

/** Name of a `data:` image in its marker: it has no file. */
export const inlineImageName = 'inline'

/** Whether an image source carries its own bytes (`data:` URI). */
export function isDataSource(source: string): boolean {
  return /^\s*<?\s*data:/i.test(source)
}

/** Characters that would end the marker, its quotes or its line, or open code, as HTML entities. */
const altEntities: Record<string, string> = {
  '&amp;': '&',
  '&quot;': '"',
  '&lt;': '<',
  '&gt;': '>',
  '&#45;': '-',
  '&#96;': '`',
}
const entityOf = new Map(Object.entries(altEntities).map(([entity, character]) => [character, entity]))

function encodedAlt(alt: string): string {
  return oneLine(alt).replace(/[&"<>`]|-(?=-)/g, (character) => entityOf.get(character) ?? character)
}

/** Text of an attribute: the few entities a marker or an HTML image needs. */
function decodedAlt(alt: string): string {
  return alt.replace(/&(?:amp|quot|lt|gt|#45|#96);/g, (entity) => altEntities[entity] ?? entity)
}

/** Alt text of an HTML image, written so that it stays the alt text of a Markdown image, in a table too. */
export function markdownAlt(text: string): string {
  return oneLine(text)
    .replaceAll('[', '(')
    .replaceAll(']', ')')
    .replaceAll('`', "'")
    .replace(/[\\|]/g, String.raw`\$&`)
}

/**
 * Comment left where a local image was: invisible in the preview, it is
 * replaced by the attachment once the image is stored, and stays when the
 * image cannot be imported, so that it can be attached later. Names the
 * file as referenced, or `inline` for a `data:` image, and keeps the alt
 * text of the image (Markdown): `<!-- image: a.png alt="A cat" -->`.
 */
export function imageMarker(source: string, alt = ''): string {
  const trimmed = source.trim().replace(/^<|>$/g, '')
  const name = isDataSource(trimmed) ? inlineImageName : decoded(trimmed.replace(/^file:\/\//i, ''))
  const kept = encodedAlt(alt)
  return `<!-- image: ${name
    .replace(/-{2,}/g, '-')
    .replace(/[<>\r\n]/g, ' ')
    .trim()}${kept ? `${markerAltOpening}${kept}"` : ''} -->`
}

const markerAltOpening = ' alt="'

export interface ImageMarker {
  /** The image as the note names it. */
  name: string
  /** Alt text of the image, empty when it had none. */
  alt: string
}

/** Reads what stands between `<!-- image: ` and ` -->`; markers of earlier imports have no alt text. */
export function readImageMarker(content: string): ImageMarker {
  const text = content.trim()
  const opening = text.endsWith('"') ? text.lastIndexOf(markerAltOpening) : -1
  if (opening < 0) return { name: text, alt: '' }
  return {
    name: text.slice(0, opening).trim(),
    alt: decodedAlt(text.slice(opening + markerAltOpening.length, -1)),
  }
}

/**
 * Brackets, angle brackets and quotes never run past the next opening one:
 * each attempt stops early, so hostile text (`![![![…`) is read in linear time.
 */
const markdownImage = /!\[([^\][]*)\]\(\s*(<[^<>\n]*>|[^)\s]+)(?:\s+(?:"[^"\n]*"|'[^'\n]*'))?\s*\)/
const htmlImage = /<img\b[^<>]*?\bsrc\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)'|([^\s<>]+))[^<>]*>/
const htmlAlt = /\salt\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)'|([^\s"'<>]+))/i
const inlineCode = /(`[^`\n]*`)/

/** A Markdown image or an HTML one, in one pass: images are found in the order of the text. */
const localImage = new RegExp(`${markdownImage.source}|${htmlImage.source}`, 'gi')

export interface Stripped {
  body: string
  /** Local images replaced by a marker. */
  images: number
  /** `data:` URIs of the inline ones, in the order of their markers. */
  inline: string[]
}

function htmlImageAlt(tag: string): string {
  const [, ...values] = htmlAlt.exec(tag) ?? []
  return markdownAlt(decodedAlt(values.find((value) => value !== undefined) ?? ''))
}

function stripFromText(text: string): Stripped {
  const sources: string[] = []
  const body = text.replace(localImage, (match: string, alt?: string, ...groups: (string | undefined)[]) => {
    const source = groups.slice(0, 4).find((group) => group !== undefined) ?? ''
    if (isRemoteSource(source.replace(/^</, ''))) return match
    sources.push(source)
    return imageMarker(source, alt ?? htmlImageAlt(match))
  })
  return { body, images: sources.length, inline: sources.filter(isDataSource) }
}

function joined(parts: readonly Stripped[]): Stripped {
  return {
    body: parts.map((part) => part.body).join(''),
    images: parts.reduce((sum, part) => sum + part.images, 0),
    inline: parts.flatMap((part) => part.inline),
  }
}

export interface Segment {
  text: string
  code: boolean
}

/**
 * Splits Markdown into prose and fenced code (fences included), cut where
 * the tasks and the list numbering cut it (`fencedLines`). A block left open
 * runs to the end, like in the preview.
 */
export function fencedSegments(markdown: string): Segment[] {
  const lines = markdown.split(/(?<=\n)/)
  const fenced = fencedLines(lines.map((line) => line.replace(/\r?\n$/, '')))
  return lines
    .reduce<Segment[]>((segments, line, index) => {
      const code = fenced[index] ?? false
      const last = segments.at(-1)
      // Appended in place: copying the segments on every line would be quadratic on long notes.
      if (last?.code === code) last.text += line
      else segments.push({ text: line, code })
      return segments
    }, [])
    .filter((segment) => segment.text !== '')
}

/**
 * Markdown cut into prose and code (fenced blocks and inline code), in
 * order: what is written as code is never read as an image or a marker.
 */
export function codeSegments(markdown: string): Segment[] {
  return fencedSegments(markdown).flatMap((segment) =>
    segment.code
      ? [segment]
      : segment.text.split(inlineCode).map((text, index) => ({ text, code: index % 2 === 1 }))
  )
}

/**
 * Markdown without its local images (relative paths, `file:` and `data:`
 * sources), each replaced by `imageMarker`; images on the web are kept.
 * Fenced code blocks and inline code are left untouched.
 */
export function stripLocalImages(markdown: string): Stripped {
  return joined(
    codeSegments(markdown).map((segment) =>
      segment.code ? { body: segment.text, images: 0, inline: [] } : stripFromText(segment.text)
    )
  )
}

/** Text on one line: runs of white space become a single space. */
export function oneLine(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim()
}

/** Names of a comma separated list (`<meta name="keywords">`), without empty ones. */
export function splitKeywords(text: string | null | undefined): string[] {
  return (text ?? '')
    .split(',')
    .map((keyword) => keyword.trim())
    .filter((keyword) => keyword !== '')
}

/** Private-use characters around a placeholder number: never in real text. */
export const placeholderOpen = '\uE000'
export const placeholderClose = '\uE001'

/** Stands for the removed image number `index` until the text is converted. */
export function imagePlaceholder(index: number): string {
  return `${placeholderOpen}${index}${placeholderClose}`
}

const placeholder = new RegExp(`${placeholderOpen}(\\d+)${placeholderClose}`, 'g')

/** Puts each image marker back where its placeholder stands. */
export function restoreImageMarkers(markdown: string, markers: readonly string[]): string {
  return markdown.replace(placeholder, (_match, index: string) => markers[Number(index)] ?? '')
}

export interface ListItemInput {
  /** Markdown of the item's content, as the converter gives it. */
  content: string
  /** `- ` or `3. `. */
  prefix: string
  /** Whether another item follows in the list. */
  followed: boolean
}

/**
 * A list item as the app writes it: one space after the marker, continuation
 * lines indented under the text, one line break before the next item.
 */
export function markdownListItem({ content, prefix, followed }: ListItemInput): string {
  const text = content
    .replace(/^\n+/, '')
    .replace(/\n+$/, '\n')
    .replace(/^(\[[ x]\])\s+/, '$1 ')
    .replace(/\n(?=.)/g, `\n${' '.repeat(prefix.length)}`)
  return prefix + text + (followed && !text.endsWith('\n') ? '\n' : '')
}
