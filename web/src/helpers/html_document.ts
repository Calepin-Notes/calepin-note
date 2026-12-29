import { alertTokens, brand, codePalettes, colors, fontStacks, lightColors, radii } from '@calepin/shared'
import { escapeHtml } from './code_html'

/**
 * Standalone HTML file of an exported note (SPEC §8.8): one document with
 * its own small style sheet built from the brand tokens, and no external
 * resource, so it opens the same anywhere, offline included.
 */
export interface HtmlDocumentInput {
  title: string
  /** Language of the document (the app's locale). */
  lang: string
  /** Rendered, sanitized note body. */
  body: string
}

/**
 * Content Security Policy of exported files: nothing runs and nothing loads
 * but inline styles (the sheet below, a few font styles of the code, Mermaid's `<style>`)
 * and images. A body that slipped past the sanitizer still cannot run a
 * script once the file is opened from disk.
 */
export const EXPORT_CONTENT_SECURITY_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src * data:"

/** Style sheet of exported notes; every value comes from brand.ts. */
export function exportStylesheet(): string {
  return [
    `body{margin:0 auto;max-width:48rem;padding:2rem 1.5rem;background:${colors.page};color:${colors.ink};font-family:${fontStacks.body};line-height:1.6}`,
    `h1,h2,h3,h4,h5,h6{font-family:${fontStacks.display};line-height:1.25}`,
    `a{color:${colors['accent-strong']}}`,
    `mark a,.markdown-alert a,:not(pre)>code a,a code{color:${colors.ink}}`,
    `code,pre,kbd{font-family:${fontStacks.mono};font-size:.9em}`,
    `:not(pre)>code{background:${colors['surface-muted']};border-radius:${radii.tile};padding:.1em .35em}`,
    `pre{background:${colors['surface-muted']};border:2px solid ${colors.line};border-radius:${radii.code};padding:1rem;overflow:auto}`,
    ...Object.entries(codePalettes.light).map(([token, color]) => `.syntax-${token}{color:${color}}`),
    `.syntax-comment{font-style:italic}`,
    `.syntax-deleted{color:${lightColors.danger}}.syntax-inserted{color:${lightColors.success}}`,
    `figure{margin:1rem 0}`,
    `.code-block-header{display:flex;gap:.75rem;font-family:${fontStacks.mono};font-size:.8em;color:${colors['ink-soft']}}`,
    `.github-snippet-repo,.github-snippet-note{margin-left:.75rem}`,
    `blockquote{margin:1rem 0;padding:0 1rem;border-left:4px solid ${colors.line};color:${colors['ink-soft']}}`,
    `table{border-collapse:collapse}th,td{border:2px solid ${colors.line};padding:.35rem .6rem}`,
    `img,svg{max-width:100%;height:auto}`,
    `mark{background:${colors.sun};color:${colors.ink}}`,
    `hr{border:0;border-top:2px solid ${colors.line}}`,
    `.markdown-alert{margin:1rem 0;padding:.5rem 1rem;border-left:4px solid ${colors.line};border-radius:${radii.tile};background:${colors['surface-muted']}}`,
    ...Object.entries(alertTokens).map(
      ([kind, token]) => `.markdown-alert-${kind}{border-left-color:${lightColors[token]}}`
    ),
    `.markdown-alert-title{font-weight:600}`,
    `.task-list-item{list-style:none}`,
    `.katex-display{display:block;margin:1rem 0;text-align:center;overflow-x:auto}`,
  ].join('\n')
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

/**
 * Whether a rendered body starts with the title as its own `#` heading,
 * formatting and kind of white space aside: the title is not repeated then.
 */
export function startsWithTitle(body: string, title: string): boolean {
  const template = document.createElement('template')
  template.innerHTML = body
  const first = [...template.content.childNodes].find(
    (node) => node instanceof Element || (node instanceof Text && node.data.trim() !== '')
  )
  return first?.nodeName === 'H1' && oneLine(first.textContent ?? '') === oneLine(title)
}

/**
 * The whole document. The title is escaped; the body is inserted as is (it
 * comes out of the preview's sanitizer).
 */
export function htmlDocument(input: HtmlDocumentInput): string {
  const title = escapeHtml(input.title)
  return [
    '<!doctype html>',
    `<html lang="${escapeHtml(input.lang)}">`,
    '<head>',
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${EXPORT_CONTENT_SECURITY_POLICY}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<meta name="generator" content="${escapeHtml(brand.name)}">`,
    `<title>${title}</title>`,
    `<style>\n${exportStylesheet()}\n</style>`,
    '</head>',
    '<body>',
    '<article>',
    ...(startsWithTitle(input.body, input.title) ? [] : [`<h1>${title}</h1>`]),
    input.body,
    '</article>',
    '</body>',
    '</html>',
    '',
  ].join('\n')
}
