import {
  imageMarker,
  imagePlaceholder,
  isDataSource,
  isRemoteSource,
  markdownAlt,
  oneLine,
  splitKeywords,
} from '@/helpers/import_text'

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
  /** `data:` URIs of the inline images removed, in the order of the content. */
  inlineImages: string[]
}

function metaContent(doc: Document, names: readonly string[]): string | undefined {
  const wanted = new Set(names)
  const meta = [...doc.querySelectorAll('meta[name]')].find((element) =>
    wanted.has((element.getAttribute('name') ?? '').toLowerCase())
  )
  return meta?.getAttribute('content')?.trim() || undefined
}

/** Replaces local images by numbered placeholders; gives their sources and alt texts. */
function removeLocalImages(root: HTMLElement): { source: string; alt: string }[] {
  const local = [...root.querySelectorAll('img')].filter(
    (image) => !isRemoteSource(image.getAttribute('src') ?? '')
  )
  return local.map((image, index) => {
    image.replaceWith(root.ownerDocument.createTextNode(imagePlaceholder(index)))
    return { source: image.getAttribute('src') ?? '', alt: markdownAlt(image.getAttribute('alt') ?? '') }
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
  for (const block of empty) block.remove()
}

/** Line breaks ending a block add nothing: blocks are already set apart. */
function removeTrailingBreaks(root: HTMLElement): void {
  const trailing = [...root.querySelectorAll('br')].filter((line) => {
    const after = line.nextSibling
    const isLast = after === null || (after.nextSibling === null && oneLine(after.textContent) === '')
    return isLast && line.parentElement !== root
  })
  for (const line of trailing) line.remove()
}

export function readHtmlNote(html: string): HtmlNote {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const root = doc.body
  const title =
    oneLine(doc.querySelector('title')?.textContent) || oneLine(root.querySelector('h1')?.textContent)
  const head = {
    created: metaContent(doc, ['created', 'dcterms.created', 'date']),
    updated: metaContent(doc, ['modified', 'dcterms.modified', 'last-modified']),
    tags: splitKeywords(metaContent(doc, ['keywords'])),
  }
  const unwanted = root.querySelectorAll('script, style, noscript, template, title, meta, link')
  for (const node of unwanted) node.remove()
  const removed = removeLocalImages(root)
  const images = {
    imageMarkers: removed.map(({ source, alt }) => imageMarker(source, alt)),
    inlineImages: removed.map(({ source }) => source).filter(isDataSource),
  }
  if (title) removeRepeatedTitle(root, title)
  removeTrailingBreaks(root)
  removeEmptyLines(root)
  return { title: title || null, ...head, root, ...images }
}
