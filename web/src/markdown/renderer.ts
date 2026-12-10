import markdownIt, { type MarkdownIt, type RendererRule } from 'markdown-it'
import { alert } from '@mdit/plugin-alert'
import { footnote } from '@mdit/plugin-footnote'
import { sub } from '@mdit/plugin-sub'
import { sup } from '@mdit/plugin-sup'
import { tasklist } from '@mdit/plugin-tasklist'
import { tex } from '@mdit/plugin-tex'
import type { GithubPermalink } from '@calepin/shared'
import { escapeHtml } from '@/helpers/code_html'
import type { GithubSnippetState } from '@/helpers/github_snippets'
import { alertTypes, isRenderEnv, type AlertType, type PreviewLabels, type RenderEnv } from './env'
import { blockRules } from './block_rules'
import { fenceRules } from './fence_rules'
import { githubRules } from './github_rules'
import { imageRules } from './image_rules'
import { inlineRules } from './inline_rules'
import { renderMath } from './math'
import { sanitizeHtml } from './sanitize'

/**
 * Markdown to safe HTML for the preview (SPEC §8.2, §8.3): GitHub Markdown
 * (tables, task lists, strikethrough, footnotes, alerts, autolinks),
 * subscript and superscript, KaTeX math (loaded on demand, see `math.ts`),
 * highlighted code, Mermaid diagrams and GitHub code snippets. Raw HTML such as `<mark>` is
 * allowed, then sanitized.
 */
export interface RenderOptions {
  labels: PreviewLabels
  highlight?: (code: string, lang: string) => string | null
  /**
   * Code known for a GitHub link alone in its paragraph (see `github_rules.ts`).
   * Without it, or when it answers `null`, such a link stays a link.
   */
  githubSnippet?: (link: GithubPermalink) => GithubSnippetState | null
  /**
   * `false` (the device setting is off): GitHub links are ordinary links and
   * none is listed in `githubLinks`, so nothing is loaded. On by default.
   */
  githubSnippets?: boolean
}

export interface RenderResult {
  html: string
  codeBlocks: { code: string; lang: string }[]
  /** GitHub links standing alone in a paragraph, shown as snippets or not. */
  githubLinks: GithubPermalink[]
}

const alertTitle: RendererRule = (tokens, index, _options, env) => {
  const type = (tokens[index]?.markup ?? 'note') as AlertType
  const title = isRenderEnv(env) ? env.labels.alerts[type] : type
  return `<p class="markdown-alert-title">${escapeHtml(title)}</p>`
}

/** KaTeX macros defined while rendering one note (`\gdef`), reset at each render. */
let mathMacros: Record<string, string> = {}

function createMarkdown(): MarkdownIt {
  const md = markdownIt({ html: true, linkify: true, typographer: false })
  md.use(alert, { alertNames: [...alertTypes], titleRenderer: alertTitle })
    .use(footnote)
    .use(tasklist, { disabled: false, label: true })
    .use(sub)
    .use(sup)
    .use(tex, { render: (content, displayMode) => renderMath(content, displayMode, mathMacros) })
  blockRules(md)
  fenceRules(md)
  githubRules(md)
  imageRules(md)
  inlineRules(md)
  return md
}

let markdown: MarkdownIt | null = null

/** The configured parser, shared with heading extraction. */
export function markdownParser(): MarkdownIt {
  markdown ??= createMarkdown()
  return markdown
}

export function renderMarkdown(source: string, options: RenderOptions): RenderResult {
  const env: RenderEnv = {
    labels: options.labels,
    highlight: options.highlight ?? (() => null),
    nonce: crypto.randomUUID(),
    codeBlocks: [],
    githubSnippets: options.githubSnippets ?? true,
    githubSnippet: options.githubSnippet ?? (() => null),
    githubLinks: [],
  }
  mathMacros = {}
  const html = markdownParser().render(source, env)
  return { html: sanitizeHtml(html, env.nonce), codeBlocks: env.codeBlocks, githubLinks: env.githubLinks }
}
