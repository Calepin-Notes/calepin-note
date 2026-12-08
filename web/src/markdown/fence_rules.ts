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
function sourceLine(token: Token): string {
  return String((token.map?.[0] ?? 0) + 1)
}

/** Marks a figure as written by the renderer: its whole content is kept as is. */
function trusted(env: RenderEnv): string {
  return `data-trust-tree="${env.nonce}"`
}

function button(action: string, label: string, icon: string): string {
  const text = escapeHtml(label)
  return `<button type="button" class="preview-button" data-action="${action}" aria-label="${text}" title="${text}">${icon}</button>`
}

function codeBlock(token: Token, env: RenderEnv): string {
  const { lang, title } = parseFenceInfo(token.info)
  if (lang) env.codeBlocks.push({ code: token.content, lang })
  const highlighted = lang ? env.highlight(token.content, lang) : null
  const header = [
    `<span class="code-block-title">${escapeHtml(title ?? '')}</span>`,
    lang ? `<span class="code-block-lang">${escapeHtml(lang)}</span>` : '',
    button('copy-code', env.labels.copy, icons.copy),
  ].join('')
  return (
    `<figure class="code-block" data-source-line="${sourceLine(token)}" ${trusted(env)}>` +
    `<figcaption class="code-block-header">${header}</figcaption>` +
    `<pre data-lang="${escapeHtml(lang)}"><code>${highlighted ?? plainCodeHtml(token.content)}</code></pre></figure>`
  )
}

function diagramToolbar(labels: PreviewLabels): string {
  return [
    button('diagram-zoom-in', labels.zoomIn, icons.zoomIn),
    button('diagram-zoom-out', labels.zoomOut, icons.zoomOut),
    button('diagram-reset', labels.resetZoom, icons.reset),
    button('diagram-fullscreen', labels.fullscreen, icons.fullscreen),
  ].join('')
}

function diagram(token: Token, env: RenderEnv): string {
  return (
    `<figure class="diagram" data-source-line="${sourceLine(token)}" ${trusted(env)}>` +
    `<div class="diagram-toolbar">${diagramToolbar(env.labels)}</div>` +
    `<div class="diagram-viewport"><div class="diagram-canvas">` +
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
