import type { MarkdownIt, RendererRule, Token } from 'markdown-it'
import { escapeHtml, plainCodeHtml } from '@/helpers/code_html'
import { parseFenceInfo } from '@/helpers/fence_info'
import { isRenderEnv, type PreviewLabels, type RenderEnv } from './env'
import { icons } from './icons'

/**
 * Fenced code: a header with the file name and a copy button, numbered
 * lines, Shiki highlighting when cached (SPEC §8.3). `mermaid` blocks become
 * diagrams with zoom, pan and full screen controls.
 */
export function sourceLine(token: Token): string {
  return String((token.map?.[0] ?? 0) + 1)
}

/** Marks a figure as written by the renderer: its whole content is kept as is. */
export function trusted(env: RenderEnv): string {
  return `data-trust-tree="${env.nonce}"`
}

/** Icon button of the preview; `attributes` is HTML written by the renderer. */
export function previewButton(action: string, label: string, icon: string, attributes = ''): string {
  const text = escapeHtml(label)
  return `<button type="button" class="preview-button" data-action="${action}" aria-label="${text}" title="${text}" ${attributes}>${icon}</button>`
}

/** A block of code as the preview shows it, whatever it comes from (fence, GitHub snippet). */
export interface CodeFigure {
  code: string
  /** Language for the highlighter, empty for plain code. */
  lang: string
  /** Header content before the copy button: HTML written by the renderer, already escaped. */
  header: string
  /** Source line of the block (`data-source-line`). */
  sourceLine: string
  /** Number shown for the first line (1 by default). */
  firstLine?: number
  className?: string
}

export function codeFigure(figure: CodeFigure, env: RenderEnv): string {
  const { code, lang, firstLine = 1 } = figure
  if (lang) env.codeBlocks.push({ code, lang })
  const highlighted = lang ? env.highlight(code, lang) : null
  const classes = ['code-block', figure.className].filter(Boolean).join(' ')
  // The line counter of the style sheet starts after the lines left out.
  const numbering =
    Number.isSafeInteger(firstLine) && firstLine > 1
      ? ` style="counter-reset: code-line ${firstLine - 1}"`
      : ''
  return (
    `<figure class="${classes}" data-source-line="${figure.sourceLine}" ${trusted(env)}>` +
    `<figcaption class="code-block-header">${figure.header}${previewButton('copy-code', env.labels.copy, icons.copy)}</figcaption>` +
    `<pre data-lang="${escapeHtml(lang)}"${numbering}><code>${highlighted ?? plainCodeHtml(code)}</code></pre></figure>`
  )
}

function codeBlock(token: Token, env: RenderEnv): string {
  const { lang, title } = parseFenceInfo(token.info)
  const header =
    `<span class="code-block-title">${escapeHtml(title ?? '')}</span>` +
    (lang ? `<span class="code-block-lang">${escapeHtml(lang)}</span>` : '')
  return codeFigure({ code: token.content, lang, header, sourceLine: sourceLine(token) }, env)
}

function diagramToolbar(labels: PreviewLabels): string {
  return [
    previewButton('diagram-zoom-in', labels.zoomIn, icons.zoomIn),
    previewButton('diagram-zoom-out', labels.zoomOut, icons.zoomOut),
    previewButton('diagram-reset', labels.resetZoom, icons.reset),
    previewButton('diagram-fullscreen', labels.fullscreen, icons.fullscreen),
  ].join('')
}

function diagram(token: Token, env: RenderEnv): string {
  return (
    `<figure class="diagram" data-source-line="${sourceLine(token)}" ${trusted(env)}>` +
    `<div class="diagram-toolbar">${diagramToolbar(env.labels)}</div>` +
    `<div class="diagram-viewport" tabindex="0" role="group" aria-label="${escapeHtml(env.labels.diagram)}">` +
    `<div class="diagram-canvas">` +
    `<pre class="diagram-source">${escapeHtml(token.content)}</pre></div></div></figure>`
  )
}

const renderFence: RendererRule = (tokens, index, _options, env) => {
  const token = tokens[index]
  if (!token || !isRenderEnv(env)) return ''
  return parseFenceInfo(token.info).lang === 'mermaid' ? diagram(token, env) : codeBlock(token, env)
}

export function fenceRules(md: MarkdownIt): void {
  md.renderer.rules.fence = renderFence
}
