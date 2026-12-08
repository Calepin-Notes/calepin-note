import { brand } from '@calepin/shared'

/**
 * Links between notes are plain Markdown links with the app's URL scheme
 * (`calepin://note/<id>`, SPEC §8.10), so they also work from the desktop
 * app and outside it. The fragment targets a line (`#L12`), a range of lines
 * (`#L12-L20`) or a heading (`#heading-slug`).
 */
export type NoteLinkTarget =
  | { kind: 'note' }
  | { kind: 'lines'; from: number; to: number }
  | { kind: 'heading'; slug: string }

export interface NoteLink {
  noteId: string
  target: NoteLinkTarget
}

const prefix = `${brand.urlScheme}://note/`
const linesFragment = /^L(\d+)(?:-L?(\d+))?$/

function fragmentOf(target: NoteLinkTarget): string {
  if (target.kind === 'lines') {
    return target.to > target.from ? `#L${target.from}-L${target.to}` : `#L${target.from}`
  }
  if (target.kind === 'heading') return `#${target.slug}`
  return ''
}

export function noteLinkHref(link: NoteLink): string {
  return `${prefix}${link.noteId}${fragmentOf(link.target)}`
}

/** Decodes a URL fragment; a malformed escape is kept as written. */
export function decodeFragment(fragment: string): string {
  try {
    return decodeURIComponent(fragment)
  } catch {
    return fragment
  }
}

function parseFragment(fragment: string): NoteLinkTarget {
  if (fragment === '') return { kind: 'note' }
  const lines = linesFragment.exec(fragment)
  if (!lines) return { kind: 'heading', slug: decodeFragment(fragment) }
  const from = Number(lines[1])
  const to = lines[2] ? Number(lines[2]) : from
  return { kind: 'lines', from: Math.min(from, to), to: Math.max(from, to) }
}

/** The note link an href points to, or `null` for any other URL. */
export function parseNoteLink(href: string): NoteLink | null {
  if (!href.startsWith(prefix)) return null
  const [noteId = '', fragment = ''] = href.slice(prefix.length).split('#', 2)
  if (!/^[\w-]+$/.test(noteId)) return null
  return { noteId, target: parseFragment(fragment) }
}

/** Escapes the characters that would end the text of a Markdown link. */
export function escapeLinkText(text: string): string {
  return text.replace(/([[\]\\])/g, '\\$1')
}

export function noteLinkMarkdown(text: string, link: NoteLink): string {
  return `[${escapeLinkText(text)}](${noteLinkHref(link)})`
}

/** Prefix of every note link, for the sanitizer's allowed URLs. */
export const noteLinkPrefix = prefix
