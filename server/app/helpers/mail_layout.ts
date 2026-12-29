import { brand, colors, fontStacks } from '@calepin/shared/brand'

export interface MailContent {
  locale: string
  /** Also the title of the HTML document. */
  subject: string
  heading: string
  paragraphs: string[]
  action: { label: string; url: string }
  footer: string
}

/** What every e-mail shows around its content. */
export interface MailChrome {
  /** Address of the logo, a PNG: mail clients do not show SVG. */
  logoUrl: string
  /** Introduces the plain address under the button, in the reader's language. */
  linkHint: string
}

/** Displayed size of the logo: above the 140 px the brand asks for, at the ratio of the kit's file. */
const logoSize = { width: 190, height: 40 }

/**
 * Keeps the text of the e-mail out of the preview of the inbox: invisible
 * characters fill the room left after the preview text.
 */
const previewFiller = '&#847;&zwnj;&nbsp;'.repeat(100)

const escapeMap: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

/**
 * Escapes text for safe interpolation into HTML.
 */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => escapeMap[char] ?? char)
}

/**
 * Plain-text alternative of a transactional e-mail.
 */
export function renderMailText(content: MailContent): string {
  return [
    content.heading,
    '',
    ...content.paragraphs,
    '',
    content.action.url,
    '',
    content.footer,
  ].join('\n')
}

/**
 * Branded HTML of a transactional e-mail: page background, white card with a
 * 2px line border, the logo (its text when images are blocked), pill button in
 * accent-strong (accessible with page text) with its address in plain under it.
 * The first paragraph is the preview text of the inbox. Light only: the
 * `color-scheme` asks clients not to recolor it in dark mode. The card is the
 * main landmark, for clients that show the e-mail as a document of its own: a
 * role on the `div`, because `<main>` is not laid out by every client.
 */
export function renderMailHtml(content: MailContent, chrome: MailChrome): string {
  const paragraphs = content.paragraphs
    .map((text) => `<p style="margin:0 0 16px;line-height:1.6">${escapeHtml(text)}</p>`)
    .join('')
  const url = escapeHtml(content.action.url)
  return `<!doctype html>
<html lang="${escapeHtml(content.locale)}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${escapeHtml(content.subject)}</title>
<style>:root{color-scheme:light only;supported-color-schemes:light only}</style></head>
<body style="margin:0;padding:40px 16px;background:${colors.page};color:${colors.ink};font-family:${escapeHtml(fontStacks.body)};font-size:16px">
<div style="display:none;max-height:0;overflow:hidden" aria-hidden="true">${escapeHtml(content.paragraphs[0] ?? '')}${previewFiller}</div>
<div role="main" style="max-width:520px;margin:0 auto;background:#ffffff;border:2px solid ${colors.line};border-radius:24px;padding:32px">
<p style="margin:0 0 24px"><img src="${escapeHtml(chrome.logoUrl)}" alt="${escapeHtml(brand.name)}" width="${logoSize.width}" height="${logoSize.height}" style="display:block;border:0;color:${colors.ink};font-family:${escapeHtml(fontStacks.display)};font-weight:900;font-size:20px;line-height:${logoSize.height}px"></p>
<h1 style="margin:0 0 16px;font-family:${escapeHtml(fontStacks.display)};font-weight:800;font-size:24px">${escapeHtml(content.heading)}</h1>
${paragraphs}
<p style="margin:24px 0"><a href="${url}" style="display:inline-block;background:${colors['accent-strong']};color:${colors.page};text-decoration:none;font-weight:600;padding:12px 24px;border-radius:999px">${escapeHtml(content.action.label)}</a></p>
<p style="margin:0 0 24px;color:${colors['ink-soft']};font-size:13px;line-height:1.5">${escapeHtml(chrome.linkHint)}<br><a href="${url}" style="color:${colors.ink};text-decoration:underline;word-break:break-all">${url}</a></p>
<p style="margin:0;color:${colors['ink-soft']};font-size:13px;line-height:1.5">${escapeHtml(content.footer)}</p>
</div></body></html>`
}
