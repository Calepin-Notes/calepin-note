import markdownIt, { type MarkdownIt, type RendererRule } from 'markdown-it'
import { alert } from '@mdit/plugin-alert'
import { footnote } from '@mdit/plugin-footnote'
import { sub } from '@mdit/plugin-sub'
import { sup } from '@mdit/plugin-sup'
import { tasklist } from '@mdit/plugin-tasklist'
import { tex } from '@mdit/plugin-tex'
import type { GithubPermalink } from '@calepin/shared'
import { escapeHtml } from '@/helpers/code_html'
import type { PluginOwner } from '@/helpers/plugin_contributions'
import type { PluginMarkdownRule } from '@/plugins/api'
import type { GithubSnippetState } from '@/helpers/github_snippets'
import { alertTypes, isRenderEnv, type AlertType, type PreviewLabels, type RenderEnv } from './env'
import { blockRules } from './block_rules'
import { fenceRules } from './fence_rules'
import { githubRules } from './github_rules'
import { imageRules } from './image_rules'
import { listRules } from './list_rules'
import { inlineRules } from './inline_rules'
import { renderMath } from './math'
import { sanitizeHtml } from './sanitize'

/**
 * Markdown to safe HTML for the preview (SPEC §8.2, §8.3): GitHub Markdown
 * (tables, task lists, strikethrough, footnotes, alerts, autolinks),
 * subscript and superscript, KaTeX math (loaded on demand, see `math.ts`),
 * highlighted code, Mermaid diagrams and GitHub code snippets. Raw HTML such as `<mark>` is
 * allowed, then sanitized. The desktop app's plugins may add rules (#211):
 * they run after the app's own, and their output is sanitized the same way.
 */

/** A plugin's Markdown rule and who added it. */
export interface OwnedMarkdownRule {
  readonly owner: PluginOwner
  readonly rule: PluginMarkdownRule
}

/** The plugins' rules for a render, and where to report a rule that fails. */
export interface PluginMarkdown {
  /** Replaced (never changed in place) when a rule is added: the parser is rebuilt then. */
  rules: readonly OwnedMarkdownRule[]
  report: (owner: PluginOwner, error: unknown) => void
}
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
  /** Rules of the desktop app's plugins; left out, the app's own rules only. */
  plugins?: PluginMarkdown | null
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

/**
 * Installs the plugins' rules on `md`, each on its own: one that throws
 * while installing is reported and the others still apply.
 */
function installPluginRules(md: MarkdownIt, plugins: PluginMarkdown): void {
  for (const { owner, rule } of plugins.rules) {
    try {
      rule(md)
    } catch (error) {
      plugins.report(owner, error)
    }
  }
}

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
  listRules(md)
  return md
}

let markdown: MarkdownIt | null = null
/** The parser with the plugins' rules, built for the list it holds. */
let withPlugins: { rules: readonly OwnedMarkdownRule[]; md: MarkdownIt } | null = null

/** The configured parser, shared with heading extraction. */
export function markdownParser(): MarkdownIt {
  markdown ??= createMarkdown()
  return markdown
}

/** The parser with the plugins' rules, rebuilt when their list changes. */
function pluginParser(plugins: PluginMarkdown): MarkdownIt {
  if (withPlugins?.rules !== plugins.rules) {
    const md = createMarkdown()
    installPluginRules(md, plugins)
    withPlugins = { rules: plugins.rules, md }
  }
  return withPlugins.md
}

function renderEnv(options: RenderOptions): RenderEnv {
  mathMacros = {}
  return {
    labels: options.labels,
    highlight: options.highlight ?? (() => null),
    nonce: crypto.randomUUID(),
    codeBlocks: [],
    githubSnippets: options.githubSnippets ?? true,
    githubSnippet: options.githubSnippet ?? (() => null),
    githubLinks: [],
  }
}

/**
 * HTML of `source` (before sanitizing) and the env it was rendered with:
 * with the plugins' rules when there are some, and when that render throws
 * (a plugin's rule failing on this note) again with the app's own rules
 * and a fresh env, so the note never goes blank.
 */
function renderWith(source: string, options: RenderOptions): { html: string; env: RenderEnv } {
  const plugins = options.plugins
  const env = renderEnv(options)
  if (!plugins || plugins.rules.length === 0) return { html: markdownParser().render(source, env), env }
  try {
    return { html: pluginParser(plugins).render(source, env), env }
  } catch (error) {
    // eslint-disable-next-line no-console -- a plugin's own rule: its error, with its stack, belongs in the console
    console.error('a Markdown rule of a plugin failed', error)
    const fresh = renderEnv(options)
    return { html: markdownParser().render(source, fresh), env: fresh }
  }
}

export function renderMarkdown(source: string, options: RenderOptions): RenderResult {
  const { html, env } = renderWith(source, options)
  return { html: sanitizeHtml(html, env.nonce), codeBlocks: env.codeBlocks, githubLinks: env.githubLinks }
}
