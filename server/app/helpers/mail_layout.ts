import { brand, colors, fontStacks } from '@calepin/shared/brand'

export interface MailContent {
  locale: string
  heading: string
  paragraphs: string[]
  action: { label: string; url: string }
  footer: string
}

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
 * 2px line border, pill button in accent-strong (accessible with page text).
 */
export function renderMailHtml(content: MailContent): string {
  const paragraphs = content.paragraphs
    .map((text) => `<p style="margin:0 0 16px;line-height:1.6">${escapeHtml(text)}</p>`)
    .join('')
  return `<!doctype html>
<html lang="${escapeHtml(content.locale)}"><body style="margin:0;padding:40px 16px;background:${colors.page};color:${colors.ink};font-family:${escapeHtml(fontStacks.body)};font-size:16px">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border:2px solid ${colors.line};border-radius:24px;padding:32px">
<p style="margin:0 0 24px;font-family:${escapeHtml(fontStacks.display)};font-weight:900;font-size:20px">${escapeHtml(brand.name)}</p>
<h1 style="margin:0 0 16px;font-family:${escapeHtml(fontStacks.display)};font-weight:800;font-size:24px">${escapeHtml(content.heading)}</h1>
${paragraphs}
<p style="margin:24px 0"><a href="${escapeHtml(content.action.url)}" style="display:inline-block;background:${colors['accent-strong']};color:${colors.page};text-decoration:none;font-weight:600;padding:12px 24px;border-radius:999px">${escapeHtml(content.action.label)}</a></p>
<p style="margin:0;color:${colors['ink-soft']};font-size:13px;line-height:1.5">${escapeHtml(content.footer)}</p>
</div></body></html>`
}
