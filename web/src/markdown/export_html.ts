import { escapeHtml } from '@/helpers/code_html'
import type { PreviewLabels } from './env'
import { renderDiagram } from './diagrams'
import { cachedHighlight, highlightBlocks } from './highlighter'
import { loadMath } from './math'
import { renderMarkdown } from './renderer'

/**
 * Note body as HTML for an exported file (SPEC §8.8), from the preview's
 * pipeline (same Markdown rules, Shiki colors, sanitizer), then made static:
 * no preview buttons, math as MathML only (shown natively by browsers, with
 * no KaTeX style sheet or fonts to ship), Mermaid diagrams as inline SVG.
 */
export interface ExportHtmlOptions {
  labels: PreviewLabels
  /** SVG of a Mermaid diagram; throws when it cannot be drawn. */
  drawDiagram?: (source: string) => Promise<string>
  /** `data:` URI of an attachment image (null when its file is not available). */
  resolveImage?: (id: string) => Promise<string | null>
}

/** Elements only useful inside the app: buttons, and KaTeX's styled copy of each formula. */
const appOnly = ['.preview-button', '.diagram-toolbar', '.katex-html']
const appAttributes = ['data-source-line', 'data-action', 'data-note-id']

/**
 * Draws a diagram in place; when Mermaid fails, its source stays as a
 * plain code block.
 */
async function drawInPlace(figure: Element, drawDiagram: (source: string) => Promise<string>): Promise<void> {
  const canvas = figure.querySelector('.diagram-canvas')
  const source = figure.querySelector('.diagram-source')?.textContent ?? ''
  if (!canvas) return
  try {
    canvas.innerHTML = await drawDiagram(source)
  } catch {
    canvas.innerHTML = `<pre><code>${escapeHtml(source)}</code></pre>`
  }
}

/**
 * Embeds attachment images as `data:` URIs, so the exported file stands
 * alone; an image whose file is not available keeps its alt text only.
 */
async function embedImages(
  root: ParentNode,
  resolveImage: (id: string) => Promise<string | null>
): Promise<void> {
  const images = [...root.querySelectorAll('img[data-attachment-id]')]
  const ids = new Set(images.map((image) => image.getAttribute('data-attachment-id') ?? ''))
  const uris = new Map(await Promise.all([...ids].map(async (id) => [id, await resolveImage(id)] as const)))
  for (const image of images) {
    const uri = uris.get(image.getAttribute('data-attachment-id') ?? '')
    if (uri) image.setAttribute('src', uri)
    for (const name of ['data-attachment-id', 'role', 'tabindex', 'aria-label', 'class'])
      image.removeAttribute(name)
  }
}

/** Strips the app's controls from rendered HTML and draws its diagrams. */
export async function staticExportHtml(
  html: string,
  drawDiagram: (source: string) => Promise<string> = renderDiagram,
  resolveImage: (id: string) => Promise<string | null> = async () => null
): Promise<string> {
  const template = document.createElement('template')
  template.innerHTML = html
  const root = template.content
  await embedImages(root, resolveImage)
  for (const element of root.querySelectorAll(appOnly.join(','))) element.remove()
  for (const element of root.querySelectorAll(appAttributes.map((name) => `[${name}]`).join(','))) {
    for (const name of appAttributes) element.removeAttribute(name)
  }
  for (const box of root.querySelectorAll('input[type="checkbox"]')) box.setAttribute('disabled', '')
  // One diagram after the other: Mermaid renders through a single queue.
  for (const figure of root.querySelectorAll('figure.diagram')) await drawInPlace(figure, drawDiagram)
  return template.innerHTML
}

/**
 * Rendered body of a note: KaTeX and highlighting are awaited (unknown languages and
 * a failed Shiki load leave plain code), then the HTML is made static.
 */
export async function renderExportHtml(body: string, options: ExportHtmlOptions): Promise<string> {
  await loadMath()
  const first = renderMarkdown(body, { labels: options.labels, highlight: cachedHighlight })
  const highlighted = await highlightBlocks(first.codeBlocks).catch(() => false)
  const html = highlighted
    ? renderMarkdown(body, { labels: options.labels, highlight: cachedHighlight }).html
    : first.html
  return staticExportHtml(html, options.drawDiagram, options.resolveImage)
}
