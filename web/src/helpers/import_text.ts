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

/**
 * Brackets, angle brackets and quotes never run past the next opening one:
 * each attempt stops early, so hostile text (`![![![…`) is read in linear time.
 */
const markdownImage = /!\[[^\][]*\]\(\s*(<[^<>\n]*>|[^)\s]+)(?:\s+(?:"[^"\n]*"|'[^'\n]*'))?\s*\)/g
const htmlImage = /<img\b[^<>]*?\bsrc\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)'|([^\s<>]+))[^<>]*>/gi
const inlineCode = /(`[^`\n]*`)/

interface Stripped {
  body: string
  images: number
}

function stripFromText(text: string): Stripped {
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

function joined(parts: readonly Stripped[]): Stripped {
  return {
    body: parts.map((part) => part.body).join(''),
    images: parts.reduce((sum, part) => sum + part.images, 0),
  }
}

/** Prose without its local images; what is written as inline code is kept. */
function stripFromProse(text: string): Stripped {
  return joined(
    text.split(inlineCode).map((part, index) => (index % 2 === 1 ? { body: part, images: 0 } : stripFromText(part)))
  )
}

const fenceLine = /^ {0,3}(`{3,}|~{3,})/

/** The fence character a line opens or closes a code block with, if any. */
function fenceOf(line: string): string | null {
  return fenceLine.exec(line)?.[1]?.charAt(0) ?? null
}

interface Segment {
  text: string
  code: boolean
}

/**
 * Splits Markdown into prose and fenced code blocks (fences included). A
 * block left open runs to the end, like in the preview.
 */
export function fencedSegments(markdown: string): Segment[] {
  const segments: Segment[] = []
  let open: string | null = null
  let current = ''
  // A state carried from line to line: a loop reads better than a reduce.
  for (const line of markdown.split(/(?<=\n)/)) {
    const fence = fenceOf(line)
    if (open === null && fence !== null) {
      segments.push({ text: current, code: false })
      current = line
      open = fence
    } else if (open !== null && fence === open) {
      segments.push({ text: current + line, code: true })
      current = ''
      open = null
    } else {
      current += line
    }
  }
  segments.push({ text: current, code: open !== null })
  return segments.filter((segment) => segment.text !== '')
}

/**
 * Markdown without its local images (relative paths, `file:` and `data:`
 * sources), each replaced by `imageMarker`; images on the web are kept.
 * Fenced code blocks and inline code are left untouched.
 */
export function stripLocalImages(markdown: string): Stripped {
  return joined(
    fencedSegments(markdown).map((segment) =>
      segment.code ? { body: segment.text, images: 0 } : stripFromProse(segment.text)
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
