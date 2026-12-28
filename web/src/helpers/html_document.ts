import { alertTokens, brand, colors, fontStacks, lightColors, radii } from '@calepin/shared'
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
 * but inline styles (the sheet below, Shiki's colors, Mermaid's `<style>`)
 * and images. A body that slipped past the sanitizer still cannot run a
 * script once the file is opened from disk.
 */
export const EXPORT_CONTENT_SECURITY_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src * data:"

/** Style sheet of exported notes; every value comes from brand.ts. */
export function exportStylesheet(): string {
  return [
    `body{margin:0 auto;max-width:48rem;padding:2rem 1.5rem;background:${colors.cream};color:${colors.cocoa};font-family:${fontStacks.body};line-height:1.6}`,
    `h1,h2,h3,h4,h5,h6{font-family:${fontStacks.display};line-height:1.25}`,
    `a{color:${colors['coral-deep']}}`,
    `mark a,.markdown-alert a,:not(pre)>code a,a code{color:${colors.cocoa}}`,
    `code,pre,kbd{font-family:${fontStacks.mono};font-size:.9em}`,
    `:not(pre)>code{background:${colors.butter};border-radius:${radii.tile};padding:.1em .35em}`,
    `pre{background:${colors.butter};border:2px solid ${colors.outline};border-radius:${radii.code};padding:1rem;overflow:auto}`,
    `figure{margin:1rem 0}`,
    `.code-block-header{display:flex;gap:.75rem;font-family:${fontStacks.mono};font-size:.8em;color:${colors['cocoa-soft']}}`,
    `.github-snippet-repo,.github-snippet-note{margin-left:.75rem}`,
    `blockquote{margin:1rem 0;padding:0 1rem;border-left:4px solid ${colors.outline};color:${colors['cocoa-soft']}}`,
    `table{border-collapse:collapse}th,td{border:2px solid ${colors.outline};padding:.35rem .6rem}`,
    `img,svg{max-width:100%;height:auto}`,
    `mark{background:${colors.sun};color:${colors.cocoa}}`,
    `hr{border:0;border-top:2px solid ${colors.outline}}`,
    `.markdown-alert{margin:1rem 0;padding:.5rem 1rem;border-left:4px solid ${colors.outline};border-radius:${radii.tile};background:${colors.butter}}`,
    ...Object.entries(alertTokens).map(
      ([kind, token]) => `.markdown-alert-${kind}{border-left-color:${lightColors[token]}}`
    ),
    `.markdown-alert-title{font-weight:600}`,
    `.task-list-item{list-style:none}`,
    `.katex-display{display:block;margin:1rem 0;text-align:center;overflow-x:auto}`,
  ].join('\n')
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
    `<h1>${title}</h1>`,
    input.body,
    '</article>',
    '</body>',
    '</html>',
    '',
  ].join('\n')
}
