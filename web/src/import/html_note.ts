import { imageMarker, isRemoteSource } from '@/helpers/import_text'

/**
 * Reads an imported HTML file (SPEC §8.8) into a detached document: its
 * title, the dates and tags of its head, and its content ready to be turned
 * into Markdown. `DOMParser` documents are inert: no script runs, no image
 * or stylesheet is fetched.
 */
export interface HtmlNote {
  /** `<title>`, else the first level 1 heading. */
  title: string | null
  created?: string
  updated?: string
  tags: string[]
  /** Content without scripts, styles, local images and a repeated title. */
  root: HTMLElement
  /** Markers of the local images removed, by placeholder number. */
  imageMarkers: string[]
}

/** Private-use characters around a placeholder number: never in real text. */
export const placeholderOpen = ''
export const placeholderClose = ''

function metaContent(doc: Document, names: readonly string[]): string | undefined {
  const wanted = new Set(names)
  const meta = [...doc.querySelectorAll('meta[name]')].find((element) =>
    wanted.has((element.getAttribute('name') ?? '').toLowerCase())
  )
  return meta?.getAttribute('content')?.trim() || undefined
}

function oneLine(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim()
}

/** Replaces local images by numbered placeholders; resolves to their markers. */
function removeLocalImages(root: HTMLElement): string[] {
  const local = [...root.querySelectorAll('img')].filter(
    (image) => !isRemoteSource(image.getAttribute('src') ?? '')
  )
  return local.map((image, index) => {
    image.replaceWith(root.ownerDocument.createTextNode(`${placeholderOpen}${index}${placeholderClose}`))
    return imageMarker(image.getAttribute('src') ?? '')
  })
}

/**
 * Removes the heading (or first line) that only repeats the title, as
 * Apple Notes and the app's own HTML export write it.
 */
function removeRepeatedTitle(root: HTMLElement, title: string): void {
  const first =
    root.querySelector('h1') ?? [...root.children].find((child) => oneLine(child.textContent) !== '')
  if (!first || oneLine(first.textContent) !== title) return
  if (!oneLine(root.textContent).startsWith(title)) return
  first.remove()
}

/** Lines holding only a line break: paragraphs are already set apart. */
function removeEmptyLines(root: HTMLElement): void {
  const empty = [...root.querySelectorAll('div, p')].filter(
    (block) => oneLine(block.textContent) === '' && block.querySelector('img, table, hr, input') === null
  )
  empty.map((block) => block.remove())
}

/** Line breaks ending a block add nothing: blocks are already set apart. */
function removeTrailingBreaks(root: HTMLElement): void {
  const trailing = [...root.querySelectorAll('br')].filter((line) => {
    const after = line.nextSibling
    const isLast = after === null || (after.nextSibling === null && oneLine(after.textContent) === '')
    return isLast && line.parentElement !== root
  })
  trailing.map((line) => line.remove())
}

function readTags(doc: Document): string[] {
  return (metaContent(doc, ['keywords']) ?? '')
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag !== '')
}

export function readHtmlNote(html: string): HtmlNote {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const root = doc.body
  const title =
    oneLine(doc.querySelector('title')?.textContent) || oneLine(root.querySelector('h1')?.textContent)
  const head = {
    created: metaContent(doc, ['created', 'dcterms.created', 'date']),
    updated: metaContent(doc, ['modified', 'dcterms.modified', 'last-modified']),
    tags: readTags(doc),
  }
  const unwanted = root.querySelectorAll('script, style, noscript, template, title, meta, link')
  ;[...unwanted].map((node) => node.remove())
  const imageMarkers = removeLocalImages(root)
  if (title) removeRepeatedTitle(root, title)
  removeTrailingBreaks(root)
  removeEmptyLines(root)
  return { title: title || null, ...head, root, imageMarkers }
}
