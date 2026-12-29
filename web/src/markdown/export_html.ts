import type { GithubPermalink } from '@calepin/shared'
import { escapeHtml } from '@/helpers/code_html'
import type { GithubSnippetState } from '@/helpers/github_snippets'
import type { PreviewLabels } from './env'
import { renderDiagram } from './diagrams'
import { cachedGithubSnippet, loadGithubSnippets } from './github_snippets'
import { cachedHighlight, hasCutHighlights, highlightBlocks } from './highlighter'
import { loadMath } from './math'
import { renderMarkdown, type PluginMarkdown } from './renderer'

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
  /** `false` (the device setting is off): GitHub links stay links, the cache is not read. */
  githubSnippets?: boolean
  /** Rules of the desktop app's plugins (#211): the export looks like the preview. */
  plugins?: PluginMarkdown | null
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
  // Nothing moves the diagram in the exported file: its area is no tab stop there.
  for (const name of ['tabindex', 'role', 'aria-label']) canvas.parentElement?.removeAttribute(name)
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

/** Only a snippet whose code is known is embedded; any other link stays a plain link. */
function exportSnippet(link: GithubPermalink): GithubSnippetState | null {
  const state = cachedGithubSnippet(link)
  return state?.status === 'loaded' ? state : null
}

/**
 * Rendered body of a note: KaTeX and highlighting are awaited (unknown languages and
 * a failed Shiki load leave plain code), then the HTML is made static.
 * GitHub snippets come from the local cache only: an export never goes to
 * the network, so a link whose code was never shown on this device stays a link;
 * with the device setting off, every such link does.
 */
export async function renderExportHtml(body: string, options: ExportHtmlOptions): Promise<string> {
  await loadMath()
  const render = () =>
    renderMarkdown(body, {
      labels: options.labels,
      highlight: cachedHighlight,
      githubSnippet: exportSnippet,
      githubSnippets: options.githubSnippets,
      plugins: options.plugins,
    })
  let rendered = render()
  if (rendered.githubLinks.length > 0) {
    await loadGithubSnippets(rendered.githubLinks, { network: false }).catch(() => undefined)
    rendered = render()
  }
  const highlighted = await highlightBlocks(rendered.codeBlocks).catch(() => false)
  // A busy device may leave a block without colors, for good in the file: one more try.
  if (hasCutHighlights(rendered.codeBlocks)) await highlightBlocks(rendered.codeBlocks)
  const html = highlighted ? render().html : rendered.html
  return staticExportHtml(html, options.drawDiagram, options.resolveImage)
}
