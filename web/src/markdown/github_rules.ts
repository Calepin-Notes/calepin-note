import type { MarkdownIt, RendererRule, StateCore, Token } from 'markdown-it'
import { githubSnippetFileName, parseGithubPermalink, type GithubPermalink } from '@calepin/shared'
import { escapeHtml } from '@/helpers/code_html'
import { githubSnippetLanguage, githubSnippetRange, type GithubSnippetState } from '@/helpers/github_snippets'
import { isRenderEnv, type RenderEnv } from './env'
import { codeFigure, sourceLine, trusted } from './fence_rules'

/**
 * GitHub code snippets (SPEC §8.3): a paragraph made of nothing but a link
 * to a line range of a file on github.com (bare URL, `<url>` or
 * `[text](url)`) is shown as the code itself, in the look of a fenced block.
 *
 * The rule is the same wherever the paragraph is (top level, list item,
 * quote, alert): the link must be alone in its paragraph. A link inside a
 * sentence, next to another link, in a task item, a heading or a table cell
 * stays an ordinary link.
 *
 * The code comes from GitHub, so it is untrusted: it is only ever written
 * escaped, or through the highlighter like any fenced code. The renderer
 * does not fetch: it shows what `env.githubSnippet` knows and lists the
 * links it met (`env.githubLinks`) for the loader. With the device setting
 * off (`env.githubSnippets`), it does neither: every link stays a link.
 */
const tokenType = 'github_snippet'

interface SnippetMeta extends Record<string, unknown> {
  link: GithubPermalink
  href: string
  state: GithubSnippetState
}

/** The only link of a paragraph's inline content, when nothing else stands next to it. */
function loneLinkHref(inline: Token): string | null {
  const children = (inline.children ?? []).filter((child) => child.type !== 'text' || child.content !== '')
  const isWrapped = children[0]?.type === 'link_open' && children.at(-1)?.type === 'link_close'
  const linkCount = children.filter((child) => child.type === 'link_open').length
  if (!isWrapped || linkCount !== 1) return null
  const href = children[0]?.attrGet('href')
  return typeof href === 'string' ? href : null
}

/** What to show in place of the paragraph that starts at `index`, if it is a snippet. */
function snippetAt(tokens: readonly Token[], index: number, env: RenderEnv): SnippetMeta | null {
  const [open, inline, close] = [tokens[index], tokens[index + 1], tokens[index + 2]]
  if (open?.type !== 'paragraph_open' || inline?.type !== 'inline' || close?.type !== 'paragraph_close')
    return null
  const href = loneLinkHref(inline)
  const link = href ? parseGithubPermalink(href) : null
  if (!href || !link) return null
  env.githubLinks.push(link)
  const state = env.githubSnippet(link)
  return state ? { link, href, state } : null
}

function replaceLoneLinks(state: StateCore): void {
  const env: unknown = state.env
  if (!isRenderEnv(env) || !env.githubSnippets) return
  // Index loop: each match replaces the three tokens of its paragraph by one.
  for (let index = 0; index < state.tokens.length; index += 1) {
    const meta = snippetAt(state.tokens, index, env)
    if (!meta) continue
    const token = new state.Token(tokenType, '', 0)
    token.block = true
    token.map = state.tokens[index]?.map ?? null
    token.meta = meta
    state.tokens.splice(index, 3, token)
  }
}

/** File, lines and repository, as a link to the file on GitHub. */
function titleLink({ link, href, state }: SnippetMeta, env: RenderEnv): string {
  const range = githubSnippetRange(state.status === 'loaded' ? state.snippet : link)
  const file = `${githubSnippetFileName(link)} · ${range}`
  return (
    `<a class="code-block-title github-snippet-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(env.labels.githubSnippet.open)}">` +
    `<span class="github-snippet-file">${escapeHtml(file)}</span>` +
    `<span class="github-snippet-repo">${escapeHtml(`${link.owner}/${link.repo}`)}</span></a>`
  )
}

function note(text: string): string {
  return `<span class="github-snippet-note">${escapeHtml(text)}</span>`
}

/** The link and a message, while the code is fetched or when it cannot be shown. */
function placeholder(token: Token, meta: SnippetMeta, env: RenderEnv): string {
  const labels = env.labels.githubSnippet
  const { state } = meta
  const message = state.status === 'failed' ? labels.errors[state.reason] : labels.loading
  return (
    `<figure class="code-block github-snippet github-snippet-${state.status}" data-source-line="${sourceLine(token)}" ${trusted(env)}>` +
    `<figcaption class="code-block-header">${titleLink(meta, env)}${note(message)}</figcaption></figure>`
  )
}

function isSnippetMeta(meta: Token['meta']): meta is SnippetMeta {
  return meta !== null && 'link' in meta && 'href' in meta && 'state' in meta
}

const renderSnippet: RendererRule = (tokens, index, _options, env) => {
  const token = tokens[index]
  if (!token || !isRenderEnv(env) || !isSnippetMeta(token.meta)) return ''
  const meta = token.meta
  if (meta.state.status !== 'loaded') return placeholder(token, meta, env)
  const { snippet } = meta.state
  return codeFigure(
    {
      code: snippet.code,
      lang: githubSnippetLanguage(githubSnippetFileName(meta.link)),
      header: titleLink(meta, env) + (snippet.truncated ? note(env.labels.githubSnippet.truncated) : ''),
      sourceLine: sourceLine(token),
      firstLine: snippet.startLine,
      className: 'github-snippet',
    },
    env
  )
}

export function githubRules(md: MarkdownIt): void {
  // After the plugins' core rules: a task item's checkbox already stands next to its link.
  md.core.ruler.push('github_snippets', replaceLoneLinks)
  md.renderer.rules[tokenType] = renderSnippet
}
